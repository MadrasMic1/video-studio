"""System health, hardware detection, and model compatibility routes."""

from __future__ import annotations

from fastapi import APIRouter

from backend.downloader import download_progress_map
from backend.ffmpeg_service import ffmpeg_available
from backend.hardware_profiler import detect_hardware, get_hardware_and_models
from backend.job_queue import job_queue

router = APIRouter(prefix="/api/system", tags=["system"])


@router.get("/health")
async def health_check() -> dict:
    specs = detect_hardware()
    return {
        "status": "ok",
        "version": "1.0.0",
        "ffmpeg_available": ffmpeg_available(),
        "cuda_available": specs.vram_total_gb > 0,
        "tier": specs.tier,
        "queue_depth": job_queue.queue_depth,
        "active_job_id": job_queue.active_job_id,
    }


@router.get("/hardware-and-models")
async def hardware_and_models() -> dict:
    return get_hardware_and_models(download_progress_map=download_progress_map)


@router.get("/jobs/{job_id}")
async def get_job_status(job_id: str) -> dict:
    job = job_queue.get_job(job_id)
    if job is None:
        return {"job_id": job_id, "status": "not_found"}
    return job
