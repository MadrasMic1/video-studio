"""Video Editor API routes (/api/editor/*) powered by FFmpeg."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, File, HTTPException, UploadFile
from pydantic import BaseModel, Field

from backend.config import (
    ALLOWED_IMAGE_EXTS,
    ALLOWED_VIDEO_EXTS,
    MAX_UPLOAD_BYTES,
    make_unique_filename,
    resolve_confined_path,
    uploads_dir,
)
from backend.ffmpeg_service import export_timeline_ffmpeg, render_clip_ffmpeg
from backend.job_queue import ProgressReporter, job_queue
from backend.state_store import store

router = APIRouter(prefix="/api/editor", tags=["editor"])

TIMELINE_KEY = "editor_timeline"


class EditorClipModel(BaseModel):
    id: str
    source: Literal["basic", "pro", "upload"] = "upload"
    title: str = Field(..., min_length=1, max_length=160)
    src: str = Field(..., min_length=1, max_length=500)
    aspectRatio: str = "16:9"
    baseDuration: float = Field(default=5.0, ge=0.4, le=3600)
    trimStart: float = Field(default=0.0, ge=0.0, le=3600)
    trimEnd: float = Field(default=5.0, ge=0.4, le=3600)
    speed: float = Field(default=1.0, ge=0.25, le=2.0)
    volume: float = Field(default=80.0, ge=0.0, le=100.0)
    brightness: float = Field(default=100.0, ge=50.0, le=150.0)
    contrast: float = Field(default=100.0, ge=50.0, le=150.0)
    saturation: float = Field(default=100.0, ge=0.0, le=200.0)
    filter: Literal["normal", "matte", "noir", "warm", "cool"] = "normal"
    overlayText: str = Field(default="", max_length=240)
    overlayPosition: Literal["top", "center", "bottom"] = "bottom"
    overlaySize: float = Field(default=22.0, ge=14.0, le=72.0)
    transition: Literal["none", "fade", "dissolve", "wipe"] = "fade"
    createdAt: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())


class TrimRequest(BaseModel):
    clip: EditorClipModel
    trimStart: float = Field(..., ge=0.0)
    trimEnd: float = Field(..., ge=0.4)


class SplitRequest(BaseModel):
    clip: EditorClipModel
    splitTime: float = Field(..., ge=0.2)


class MergeRequest(BaseModel):
    clipA: EditorClipModel
    clipB: EditorClipModel
    transition: Literal["none", "fade", "dissolve", "wipe"] = "fade"


@router.post("/upload")
async def upload_editor_clip(file: UploadFile = File(...)) -> dict:
    orig = file.filename or "clip.mp4"
    ext = Path(orig).suffix.lower()
    if ext not in (ALLOWED_VIDEO_EXTS | ALLOWED_IMAGE_EXTS):
        raise HTTPException(
            status_code=400,
            detail="Unsupported media format. Allowed: MP4, WEBM, MOV, MKV, JPG, PNG, WEBP.",
        )
    data = await file.read(MAX_UPLOAD_BYTES + 1)
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="Uploaded clip exceeds max allowed size.")
    unique_name = make_unique_filename(orig, fallback_ext=ext)
    dest = resolve_confined_path(uploads_dir(), unique_name)
    dest.write_bytes(data)

    return {
        "id": f"up-{uuid.uuid4().hex[:8]}",
        "source": "upload",
        "title": Path(orig).stem[:80] or "Uploaded Clip",
        "src": f"/storage/uploads/{unique_name}",
        "aspectRatio": "16:9",
        "baseDuration": 8.0,
        "trimStart": 0.0,
        "trimEnd": 8.0,
        "speed": 1.0,
        "volume": 80,
        "brightness": 100,
        "contrast": 100,
        "saturation": 100,
        "filter": "normal",
        "overlayText": "",
        "overlayPosition": "bottom",
        "overlaySize": 22,
        "transition": "fade",
        "createdAt": datetime.now(timezone.utc).isoformat(),
    }


@router.get("/timeline")
async def get_timeline() -> list[dict]:
    return store.read(TIMELINE_KEY, [])


@router.post("/timeline")
async def save_timeline(clips: list[EditorClipModel]) -> dict:
    serialized = [c.model_dump() for c in clips]
    store.write(TIMELINE_KEY, serialized)
    return {"saved": len(serialized), "timeline": serialized}


@router.post("/split")
async def split_clip(payload: SplitRequest) -> dict:
    c = payload.clip.model_dump()
    raw_len = c["trimEnd"] - c["trimStart"]
    split_raw = c["trimStart"] + payload.splitTime * c["speed"]
    if split_raw <= c["trimStart"] + 0.3 or split_raw >= c["trimEnd"] - 0.3:
        raise HTTPException(status_code=400, detail="Split time must be inside the clip edges.")
    part_a = {
        **c,
        "id": f"{c['id']}-a-{uuid.uuid4().hex[:6]}",
        "title": f"{c['title']} (1)",
        "trimEnd": round(split_raw, 2),
    }
    part_b = {
        **c,
        "id": f"{c['id']}-b-{uuid.uuid4().hex[:6]}",
        "title": f"{c['title']} (2)",
        "trimStart": round(split_raw, 2),
    }
    return {"part_a": part_a, "part_b": part_b, "original_duration": round(raw_len, 2)}


@router.post("/trim")
async def trim_clip(payload: TrimRequest) -> dict:
    if payload.trimEnd <= payload.trimStart + 0.3:
        raise HTTPException(status_code=400, detail="trimEnd must exceed trimStart by at least 0.3s.")

    async def _job(report: ProgressReporter) -> dict:
        await report(25.0, "Trimming clip with FFmpeg")
        clip_data = payload.clip.model_dump()
        clip_data["trimStart"] = payload.trimStart
        clip_data["trimEnd"] = payload.trimEnd
        out_path = await render_clip_ffmpeg(clip_data)
        return {
            "output_path": str(out_path),
            "output_url": f"/storage/outputs/{out_path.name}",
            "clip": clip_data,
        }

    job = await job_queue.enqueue("editor", _job)
    return {"job_id": job.job_id, "status": job.status}


@router.post("/merge")
async def merge_clips(payload: MergeRequest) -> dict:
    async def _job(report: ProgressReporter) -> dict:
        await report(20.0, "Merging clips with FFmpeg")
        clip_a = payload.clipA.model_dump()
        clip_b = payload.clipB.model_dump()
        clip_b["transition"] = payload.transition
        out_path = await export_timeline_ffmpeg(
            [clip_a, clip_b],
            aspect_ratio=clip_a.get("aspectRatio", "16:9"),
            fmt="MP4 (H.264)",
            resolution="1080p",
            bitrate_mbps=16,
            file_name=f"merged-{clip_a.get('title', 'clip')}",
        )
        return {
            "output_path": str(out_path),
            "output_url": f"/storage/outputs/{out_path.name}",
        }

    job = await job_queue.enqueue("editor", _job)
    return {"job_id": job.job_id, "status": job.status}


@router.post("/render-clip")
async def render_single_clip(clip: EditorClipModel) -> dict:
    async def _job(report: ProgressReporter) -> dict:
        await report(30.0, f"Rendering {clip.title} with FFmpeg")
        out_path = await render_clip_ffmpeg(clip.model_dump())
        return {
            "output_path": str(out_path),
            "output_url": f"/storage/outputs/{out_path.name}",
        }

    job = await job_queue.enqueue("editor", _job)
    return {"job_id": job.job_id, "status": job.status}
