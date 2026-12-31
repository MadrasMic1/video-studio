"""Safe subprocess FFmpeg media pipeline (strict argument lists, no shell=True)."""

from __future__ import annotations

import asyncio
import shutil
import subprocess
import uuid
from pathlib import Path
from typing import Any

from backend.config import STORAGE_DIR, outputs_dir, resolve_confined_path, sanitize_filename

FILTER_MAP: dict[str, str] = {
    "normal": "",
    "matte": "eq=contrast=0.92:saturation=0.84:brightness=0.03",
    "noir": "hue=s=0,eq=contrast=1.28",
    "warm": "colorchannelmixer=.393:.769:.189:0:.349:.686:.168:0:.272:.534:.131,eq=saturation=1.18:contrast=1.05",
    "cool": "eq=saturation=0.75:contrast=1.08,hue=h=12",
}

FORMAT_CODECS: dict[str, tuple[str, str, str]] = {
    "MP4 (H.264)": (".mp4", "libx264", "aac"),
    "MP4 (H.265)": (".mp4", "libx265", "aac"),
    "WEBM (VP9)": (".webm", "libvpx-vp9", "libopus"),
    "MOV (ProRes)": (".mov", "prores_ks", "pcm_s16le"),
    "MP4": (".mp4", "libx264", "aac"),
    "WEBM": (".webm", "libvpx-vp9", "libopus"),
    "PNG": (".png", "png", ""),
}

RESOLUTION_HEIGHTS: dict[str, int] = {
    "480p": 480,
    "720p": 720,
    "1080p": 1080,
    "2K": 1440,
    "4K": 2160,
}

ASPECT_DIMENSIONS: dict[str, dict[str, tuple[int, int]]] = {
    "16:9": {"480p": (854, 480), "720p": (1280, 720), "1080p": (1920, 1080), "2K": (2560, 1440), "4K": (3840, 2160)},
    "9:16": {"480p": (480, 854), "720p": (720, 1280), "1080p": (1080, 1920), "2K": (1440, 2560), "4K": (2160, 3840)},
    "4:5": {"480p": (480, 600), "720p": (720, 900), "1080p": (1080, 1350), "2K": (1440, 1800), "4K": (2160, 2700)},
    "1:1": {"480p": (480, 480), "720p": (720, 720), "1080p": (1080, 1080), "2K": (1440, 1440), "4K": (2160, 2160)},
    "21:9": {"480p": (1008, 432), "720p": (1680, 720), "1080p": (2520, 1080), "2K": (3360, 1440), "4K": (3840, 1646)},
}


def ffmpeg_available() -> bool:
    return shutil.which("ffmpeg") is not None


def _run_ffmpeg(args: list[str], timeout: int = 300) -> None:
    if not ffmpeg_available():
        raise RuntimeError("FFmpeg is not installed on PATH. Run install.py or install ffmpeg.")
    cmd = ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", *args]
    res = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout, shell=False, check=False)
    if res.returncode != 0:
        raise RuntimeError(f"FFmpeg failed: {res.stderr.strip() or 'Unknown error'}")


def _resolve_local_media(src: str) -> Path:
    """Resolve a /storage/... URL safely inside STORAGE_DIR."""
    cleaned = src.strip()
    if cleaned.startswith("/storage/"):
        rel = cleaned.removeprefix("/storage/")
        return resolve_confined_path(STORAGE_DIR, rel)
    if cleaned.startswith("storage/"):
        rel = cleaned.removeprefix("storage/")
        return resolve_confined_path(STORAGE_DIR, rel)
    return resolve_confined_path(STORAGE_DIR, cleaned)


def _is_image_file(path: Path) -> bool:
    return path.suffix.lower() in {".jpg", ".jpeg", ".png", ".webp"}


def _build_atempo_chain(speed: float) -> str:
    """Chain FFmpeg atempo filters safely within [0.5, 2.0] per stage."""
    clamped = max(0.25, min(4.0, float(speed)))
    stages: list[str] = []
    remaining = clamped
    while remaining < 0.5:
        stages.append("atempo=0.5")
        remaining /= 0.5
    while remaining > 2.0:
        stages.append("atempo=2.0")
        remaining /= 2.0
    stages.append(f"atempo={remaining:.3f}")
    return ",".join(stages)


def _escape_drawtext(text: str) -> str:
    """Escape text for FFmpeg drawtext filter."""
    return (
        text.replace("\\", "\\\\")
        .replace(":", "\\:")
        .replace("'", "\\'")
        .replace("%", "\\%")
        .replace("\n", " ")
    )


def get_target_dimensions(aspect_ratio: str, resolution: str) -> tuple[int, int]:
    by_ratio = ASPECT_DIMENSIONS.get(aspect_ratio, ASPECT_DIMENSIONS["16:9"])
    return by_ratio.get(resolution, by_ratio["1080p"])


async def render_clip_ffmpeg(
    clip: dict[str, Any],
    *,
    width: int = 1280,
    height: int = 720,
    output_ext: str = ".mp4",
) -> Path:
    """Render a single EditorClip with trim, speed/slow-mo, color grade, volume, and text."""
    src_path = _resolve_local_media(str(clip.get("src", "")))
    if not src_path.exists():
        raise FileNotFoundError(f"Media file not found in storage: {src_path.name}")

    trim_start = max(0.0, float(clip.get("trimStart", 0.0)))
    trim_end = max(trim_start + 0.4, float(clip.get("trimEnd", 5.0)))
    raw_duration = trim_end - trim_start
    speed = max(0.25, min(2.0, float(clip.get("speed", 1.0))))
    effective_dur = max(0.4, raw_duration / speed)
    volume = max(0.0, min(1.0, float(clip.get("volume", 80)) / 100.0))

    brightness_css = max(50.0, min(150.0, float(clip.get("brightness", 100))))
    contrast_css = max(50.0, min(150.0, float(clip.get("contrast", 100))))
    saturation_css = max(0.0, min(200.0, float(clip.get("saturation", 100))))
    eq_b = (brightness_css - 100.0) / 100.0
    eq_c = contrast_css / 100.0
    eq_s = saturation_css / 100.0

    vf_parts = [
        f"scale={width}:{height}:force_original_aspect_ratio=increase",
        f"crop={width}:{height}",
        f"eq=brightness={eq_b:.2f}:contrast={eq_c:.2f}:saturation={eq_s:.2f}",
    ]

    preset_filter = FILTER_MAP.get(str(clip.get("filter", "normal")), "")
    if preset_filter:
        vf_parts.append(preset_filter)

    if not _is_image_file(src_path) and abs(speed - 1.0) > 0.01:
        vf_parts.append(f"setpts={1.0 / speed:.4f}*PTS")

    overlay_text = str(clip.get("overlayText", "")).strip()
    if overlay_text:
        escaped = _escape_drawtext(overlay_text[:180])
        pos = str(clip.get("overlayPosition", "bottom"))
        y_expr = "h*0.10" if pos == "top" else ("(h-text_h)/2" if pos == "center" else "h*0.82")
        font_size = max(14, min(72, int(clip.get("overlaySize", 24))))
        vf_parts.append(
            f"drawtext=text='{escaped}':fontcolor=white:fontsize={font_size}:"
            f"box=1:boxcolor=black@0.55:boxborderw=8:x=(w-text_w)/2:y={y_expr}"
        )

    transition = str(clip.get("transition", "none"))
    if transition == "fade":
        fade_len = min(0.45, effective_dur * 0.25)
        vf_parts.append(f"fade=t=in:st=0:d={fade_len:.2f}")

    out_path = outputs_dir() / f"clip-{uuid.uuid4().hex[:10]}{output_ext}"

    vcodec = "libvpx-vp9" if output_ext == ".webm" else "libx264"
    if _is_image_file(src_path):
        args = [
            "-loop", "1", "-t", f"{effective_dur:.2f}", "-i", str(src_path),
            "-vf", ",".join(vf_parts), "-r", "30", "-pix_fmt", "yuv420p",
            "-c:v", vcodec, "-an", str(out_path),
        ]
    else:
        af_parts = [f"volume={volume:.2f}"]
        if abs(speed - 1.0) > 0.01:
            af_parts.append(_build_atempo_chain(speed))
        args = [
            "-ss", f"{trim_start:.2f}", "-t", f"{raw_duration:.2f}", "-i", str(src_path),
            "-vf", ",".join(vf_parts), "-r", "30", "-pix_fmt", "yuv420p",
            "-af", ",".join(af_parts),
            "-c:v", vcodec, "-t", f"{effective_dur:.2f}", str(out_path),
        ]

    await asyncio.to_thread(_run_ffmpeg, args)
    return out_path


async def export_timeline_ffmpeg(
    timeline: list[dict[str, Any]],
    *,
    aspect_ratio: str,
    fmt: str,
    resolution: str,
    bitrate_mbps: int,
    file_name: str,
) -> Path:
    """Concatenate, adjust, upscale, and encode the timeline to the requested export format."""
    if not timeline:
        raise ValueError("Timeline is empty. Add at least one clip before exporting.")

    ext, vcodec, acodec = FORMAT_CODECS.get(fmt, FORMAT_CODECS["MP4 (H.264)"])
    width, height = get_target_dimensions(aspect_ratio, resolution)
    safe_base = sanitize_filename(file_name, default="video-studio-export")
    out_path = outputs_dir() / f"{safe_base}-{uuid.uuid4().hex[:6]}{ext}"

    # Render first clip directly for single-frame PNG exports
    if ext == ".png":
        src_path = _resolve_local_media(str(timeline[0].get("src", "")))
        args = [
            "-i", str(src_path),
            "-vf", f"scale={width}:{height}:force_original_aspect_ratio=increase,crop={width}:{height}",
            "-frames:v", "1",
            str(out_path),
        ]
        await asyncio.to_thread(_run_ffmpeg, args)
        return out_path

    rendered_parts: list[Path] = []
    try:
        for clip in timeline:
            part = await render_clip_ffmpeg(clip, width=width, height=height, output_ext=".mp4")
            rendered_parts.append(part)

        concat_list = outputs_dir() / f"concat-{uuid.uuid4().hex[:10]}.txt"
        concat_lines = [f"file '{p.resolve().as_posix()}'" for p in rendered_parts]
        concat_list.write_text("\n".join(concat_lines) + "\n", encoding="utf-8")

        bitrate_str = f"{max(2, min(60, int(bitrate_mbps)))}M"
        encode_args = [
            "-f", "concat", "-safe", "0", "-i", str(concat_list),
            "-c:v", vcodec, "-b:v", bitrate_str,
            "-pix_fmt", "yuv420p" if vcodec != "prores_ks" else "yuv422p10le",
        ]
        if acodec:
            encode_args.extend(["-c:a", acodec])
        else:
            encode_args.append("-an")
        encode_args.append(str(out_path))

        await asyncio.to_thread(_run_ffmpeg, encode_args)
        concat_list.unlink(missing_ok=True)
        return out_path
    finally:
        for part in rendered_parts:
            part.unlink(missing_ok=True)
