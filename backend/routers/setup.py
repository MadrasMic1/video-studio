"""First-run setup & smart Hugging Face model downloader API routes."""

from __future__ import annotations

import importlib.util
import shutil
import sys
from typing import Any

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from backend.config import MODELS_DIR, STORAGE_DIR, ensure_directories
from backend.downloader import delete_model_files, download_model_async, download_progress_map
from backend.hardware_profiler import get_hardware_and_models
from backend.job_queue import ProgressReporter, job_queue

router = APIRouter(prefix="/api/setup", tags=["setup"])


class DownloadRequest(BaseModel):
    model_ids: list[str] = Field(..., min_length=1, max_length=12)


def _check_pkg(name: str) -> bool:
    return importlib.util.find_spec(name) is not None


@router.get("/dependencies")
async def check_dependencies() -> dict[str, Any]:
    return {
        "python": sys.version.split()[0],
        "ffmpeg": shutil.which("ffmpeg") is not None,
        "packages": {
            "fastapi": _check_pkg("fastapi"),
            "uvicorn": _check_pkg("uvicorn"),
            "psutil": _check_pkg("psutil"),
            "pynvml": _check_pkg("pynvml"),
            "torch": _check_pkg("torch"),
            "diffusers": _check_pkg("diffusers"),
            "transformers": _check_pkg("transformers"),
            "accelerate": _check_pkg("accelerate"),
            "huggingface_hub": _check_pkg("huggingface_hub"),
            "PIL": _check_pkg("PIL"),
        },
    }


@router.get("/status")
async def setup_status() -> dict[str, Any]:
    ensure_directories()
    hw_and_models = get_hardware_and_models(download_progress_map=download_progress_map)
    deps = await check_dependencies()
    return {
        "models_dir": str(MODELS_DIR),
        "storage_dir": str(STORAGE_DIR),
        "dependencies": deps,
        **hw_and_models,
    }


@router.get("/models/{model_id}")
async def get_model_status(model_id: str) -> dict[str, Any]:
    data = get_hardware_and_models(download_progress_map=download_progress_map)
    match = next((m for m in data["models"] if m["id"] == model_id), None)
    if match is None:
        raise HTTPException(status_code=404, detail=f"Model '{model_id}' not found.")
    return match


@router.post("/download")
async def download_models(payload: DownloadRequest) -> dict[str, Any]:
    data = get_hardware_and_models(download_progress_map=download_progress_map)
    model_map = {m["id"]: m for m in data["models"]}

    for mid in payload.model_ids:
        entry = model_map.get(mid)
        if entry is None:
            raise HTTPException(status_code=404, detail=f"Unknown model ID: {mid}")
        if not entry["compatible"]:
            raise HTTPException(
                status_code=400,
                detail=f"{entry['name']} is incompatible with this machine: {entry['disabled_reason']}",
            )

    async def _job(report: ProgressReporter) -> dict[str, Any]:
        results = []
        total = len(payload.model_ids)
        for idx, mid in enumerate(payload.model_ids):
            base_pct = (idx / total) * 100.0
            span = 100.0 / total

            async def _sub_report(
                pct: float,
                stage: str,
                preview_url: str | None = None,
            ) -> None:
                await report(base_pct + (pct / 100.0) * span, stage, preview_url)

            res = await download_model_async(mid, _sub_report)
            results.append(res)
        return {"downloaded": results, "count": len(results)}

    job = await job_queue.enqueue("download", _job)
    return {"job_id": job.job_id, "status": job.status, "model_ids": payload.model_ids}


@router.delete("/models/{model_id}")
async def remove_model(model_id: str) -> dict[str, Any]:
    try:
        removed = delete_model_files(model_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return {"model_id": model_id, "removed": removed}
