"""Hardware detection and model compatibility evaluator.

Detects CPU, system RAM, GPU/VRAM/CUDA (via torch + pynvml with graceful CPU-only
fallback), and free disk space, then evaluates every model in model_registry.json.
"""

from __future__ import annotations

import json
import os
import platform
import shutil
import subprocess
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any

from backend.config import BACKEND_DIR, MODELS_DIR, PROJECT_ROOT, ensure_directories

try:
    import psutil  # type: ignore
except ImportError:  # pragma: no cover
    psutil = None  # type: ignore


REGISTRY_PATH = BACKEND_DIR / "model_registry.json"


@dataclass
class HardwareSpecs:
    cpu_model: str
    physical_cores: int
    logical_threads: int
    ram_total_gb: float
    ram_available_gb: float
    gpu_name: str | None
    cuda_version: str | None
    vram_total_gb: float
    vram_available_gb: float
    disk_free_gb: float
    tier: str
    ffmpeg_available: bool
    platform_os: str


def _detect_cpu_model() -> str:
    try:
        proc = platform.processor()
        if proc and proc.strip():
            return proc.strip()
        if platform.system() == "Linux" and Path("/proc/cpuinfo").exists():
            for line in Path("/proc/cpuinfo").read_text(encoding="utf-8", errors="ignore").splitlines():
                if "model name" in line.lower():
                    return line.split(":", 1)[1].strip()
    except OSError:
        pass
    return platform.machine() or "Unknown CPU"


def _detect_ram() -> tuple[float, float]:
    if psutil is not None:
        vm = psutil.virtual_memory()
        return round(vm.total / (1024**3), 1), round(vm.available / (1024**3), 1)
    # Minimal POSIX fallback
    try:
        page_size = os.sysconf("SC_PAGE_SIZE")
        pages = os.sysconf("SC_PHYS_PAGES")
        total = (page_size * pages) / (1024**3)
        return round(total, 1), round(total * 0.65, 1)
    except (ValueError, OSError, AttributeError):
        return 8.0, 4.0


def _detect_gpu() -> tuple[str | None, str | None, float, float]:
    """Detect NVIDIA GPU via pynvml or torch, with safe CPU-only fallback."""
    gpu_name: str | None = None
    cuda_version: str | None = None
    vram_total_gb = 0.0
    vram_avail_gb = 0.0

    # 1. Try pynvml first (does not allocate a CUDA context)
    try:
        import pynvml  # type: ignore

        pynvml.nvmlInit()
        try:
            count = pynvml.nvmlDeviceGetCount()
            if count > 0:
                handle = pynvml.nvmlDeviceGetHandleByIndex(0)
                raw_name = pynvml.nvmlDeviceGetName(handle)
                gpu_name = raw_name.decode("utf-8", errors="ignore") if isinstance(raw_name, bytes) else str(raw_name)
                mem = pynvml.nvmlDeviceGetMemoryInfo(handle)
                vram_total_gb = round(mem.total / (1024**3), 1)
                vram_avail_gb = round(mem.free / (1024**3), 1)
                try:
                    cuda_int = pynvml.nvmlSystemGetCudaDriverVersion_v2()
                    major = cuda_int // 1000
                    minor = (cuda_int % 1000) // 10
                    cuda_version = f"{major}.{minor}"
                except Exception:
                    cuda_version = None
        finally:
            pynvml.nvmlShutdown()
    except Exception:
        pass

    # 2. Enrich or fallback via torch.cuda if installed
    if gpu_name is None or cuda_version is None:
        try:
            import torch  # type: ignore

            if torch.cuda.is_available():
                if gpu_name is None:
                    gpu_name = torch.cuda.get_device_name(0)
                props = torch.cuda.get_device_properties(0)
                if vram_total_gb == 0.0:
                    vram_total_gb = round(props.total_memory / (1024**3), 1)
                if vram_avail_gb == 0.0:
                    free_bytes, _ = torch.cuda.mem_get_info(0)
                    vram_avail_gb = round(free_bytes / (1024**3), 1)
                if cuda_version is None and torch.version.cuda:
                    cuda_version = str(torch.version.cuda)
        except Exception:
            pass

    return gpu_name, cuda_version, vram_total_gb, vram_avail_gb


def _detect_disk_free_gb(target: Path) -> float:
    try:
        target.mkdir(parents=True, exist_ok=True)
        usage = shutil.disk_usage(str(target))
        return round(usage.free / (1024**3), 1)
    except OSError:
        return 0.0


def _check_ffmpeg() -> bool:
    if shutil.which("ffmpeg") is None:
        return False
    try:
        res = subprocess.run(
            ["ffmpeg", "-version"],
            capture_output=True,
            text=True,
            timeout=5,
            shell=False,
            check=False,
        )
        return res.returncode == 0
    except Exception:
        return False


def _compute_tier(vram_gb: float, ram_gb: float) -> str:
    if vram_gb <= 0:
        return "cpu_only"
    if vram_gb >= 32 and ram_gb >= 64:
        return "tier_3"
    if vram_gb >= 16 and ram_gb >= 32:
        return "tier_2"
    return "tier_1"


def detect_hardware() -> HardwareSpecs:
    """Inspect local machine specs safely without crashing on CPU-only hosts."""
    ensure_directories()
    if psutil is not None:
        phys = psutil.cpu_count(logical=False) or os.cpu_count() or 1
        logi = psutil.cpu_count(logical=True) or phys
    else:
        phys = os.cpu_count() or 1
        logi = phys

    ram_total, ram_avail = _detect_ram()
    gpu_name, cuda_version, vram_total, vram_avail = _detect_gpu()
    disk_free = _detect_disk_free_gb(MODELS_DIR if MODELS_DIR.exists() else PROJECT_ROOT)
    tier = _compute_tier(vram_total, ram_total)

    return HardwareSpecs(
        cpu_model=_detect_cpu_model(),
        physical_cores=int(phys),
        logical_threads=int(logi),
        ram_total_gb=ram_total,
        ram_available_gb=ram_avail,
        gpu_name=gpu_name,
        cuda_version=cuda_version,
        vram_total_gb=vram_total,
        vram_available_gb=vram_avail,
        disk_free_gb=disk_free,
        tier=tier,
        ffmpeg_available=_check_ffmpeg(),
        platform_os=f"{platform.system()} {platform.release()}",
    )


def load_model_registry() -> list[dict[str, Any]]:
    raw = json.loads(REGISTRY_PATH.read_text(encoding="utf-8"))
    models = raw.get("models", [])
    return models if isinstance(models, list) else []


def is_model_installed(entry: dict[str, Any]) -> bool:
    subdir = entry.get("local_subdir")
    if not subdir:
        return False
    target = (MODELS_DIR / subdir).resolve()
    try:
        target.relative_to(MODELS_DIR.resolve())
    except ValueError:
        return False
    if not target.exists():
        return False
    required = entry.get("required_files") or []
    if required:
        return all((target / f).exists() for f in required)
    # Consider installed if directory has any non-temp weight files
    for p in target.rglob("*"):
        if p.is_file() and p.suffix.lower() in {".safetensors", ".gguf", ".bin", ".pt", ".ckpt", ".json"}:
            if p.stat().st_size > 1024:
                return True
    return False


def evaluate_models(
    specs: HardwareSpecs,
    download_progress_map: dict[str, float] | None = None,
) -> list[dict[str, Any]]:
    """Evaluate every registry model against detected hardware specs."""
    progress_map = download_progress_map or {}
    models = load_model_registry()
    evaluated: list[dict[str, Any]] = []

    tier_num = {"cpu_only": 0, "tier_1": 1, "tier_2": 2, "tier_3": 3}.get(specs.tier, 0)

    for entry in models:
        min_vram = float(entry.get("min_vram_gb", 0))
        min_ram = float(entry.get("min_ram_gb", 0))
        disk_needed = float(entry.get("disk_size_gb", 0))
        model_tier = int(entry.get("tier", 1))
        supports_offload = bool(entry.get("supports_offload", False))

        reasons: list[str] = []

        # Allow small 0.25GB margin for OS/driver VRAM reservations (e.g. 7.9GB reported on 8GB card)
        effective_vram = specs.vram_total_gb + 0.25 if specs.vram_total_gb > 0 else 0.0
        effective_ram = specs.ram_total_gb + 0.5

        if specs.vram_total_gb <= 0:
            if model_tier > 1 or not supports_offload or min_vram > 8:
                reasons.append(
                    f"Requires GPU with at least {min_vram:.0f} GB VRAM (no CUDA GPU detected)"
                )
        elif effective_vram < min_vram:
            shortfall = round(min_vram - specs.vram_total_gb, 1)
            reasons.append(
                f"Requires {min_vram:.0f} GB VRAM (detected {specs.vram_total_gb:.1f} GB — {shortfall:.1f} GB short)"
            )

        if effective_ram < min_ram:
            shortfall = round(min_ram - specs.ram_total_gb, 1)
            reasons.append(
                f"Requires {min_ram:.0f} GB RAM (detected {specs.ram_total_gb:.1f} GB — {shortfall:.1f} GB short)"
            )

        compatible = len(reasons) == 0
        # Recommend models tuned for the detected tier (and safe on disk)
        recommended = False
        if compatible:
            if tier_num == 0:
                recommended = entry["id"] in {"wan-2.1-t2v-1.3b", "sdxl-lightning-fp16"}
            elif tier_num == 1:
                recommended = model_tier == 1
            elif tier_num == 2:
                recommended = model_tier in {1, 2} and entry["id"] != "wan-2.2-ti2v-5b-offload"
            else:
                recommended = model_tier in {2, 3}

        disk_warning = (
            f"Low disk space: needs {disk_needed:.1f} GB ({specs.disk_free_gb:.1f} GB free)"
            if specs.disk_free_gb < disk_needed
            else None
        )

        evaluated.append(
            {
                "id": entry["id"],
                "name": entry["name"],
                "type": entry["type"],
                "min_vram_gb": min_vram,
                "min_ram_gb": min_ram,
                "disk_size_gb": disk_needed,
                "compatible": compatible,
                "recommended": recommended,
                "disabled_reason": "; ".join(reasons) if reasons else None,
                "installed": is_model_installed(entry),
                "download_progress": float(progress_map.get(entry["id"], 0.0)),
                # Useful non-breaking metadata for setup & inference
                "engine": entry.get("engine", "diffusers"),
                "quantization": entry.get("quantization", "fp16"),
                "max_resolution": entry.get("max_resolution", "1080p"),
                "resolutions": entry.get("resolutions", ["480p", "720p", "1080p"]),
                "supports_image_input": bool(entry.get("supports_image_input", False)),
                "supports_audio": bool(entry.get("supports_audio", False)),
                "hf_repo": entry.get("hf_repo", ""),
                "disk_warning": disk_warning,
                "notes": entry.get("notes", ""),
            }
        )

    return evaluated


def get_hardware_and_models(
    download_progress_map: dict[str, float] | None = None,
) -> dict[str, Any]:
    specs = detect_hardware()
    return {
        "hardware": asdict(specs),
        "models": evaluate_models(specs, download_progress_map=download_progress_map),
    }


if __name__ == "__main__":
    print(json.dumps(get_hardware_and_models(), indent=2))
