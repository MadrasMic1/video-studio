"""Basic Studio API routes (/api/basic/*)."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, File, HTTPException, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from backend.config import (
    ALLOWED_AUDIO_EXTS,
    ALLOWED_IMAGE_EXTS,
    MAX_UPLOAD_BYTES,
    make_unique_filename,
    outputs_dir,
    resolve_confined_path,
    uploads_dir,
)
from backend.inference_engine import inference_engine
from backend.job_queue import ProgressReporter, job_queue
from backend.state_store import store

router = APIRouter(prefix="/api/basic", tags=["basic"])

HISTORY_KEY = "basic_history"


class BasicGenerateRequest(BaseModel):
    mode: Literal["image", "video"]
    model: str = Field(..., min_length=1, max_length=120)
    prompt: str = Field(default="", max_length=4000)
    aspectRatio: Literal["auto", "16:9", "9:16", "1:1", "21:9"] = "16:9"
    duration: Literal[4, 8, 12, 16] = 8
    quality: Literal["480p", "720p", "1080p", "2K", "4K"] = "1080p"
    format: Literal["MP4", "PNG", "WEBM"] = "MP4"
    uploadedAssetName: str | None = Field(default=None, max_length=200)


class BasicUpscaleRequest(BaseModel):
    sourceUrl: str = Field(..., min_length=1, max_length=500)
    targetQuality: Literal["1080p", "2K", "4K"] = "4K"
    mode: Literal["image", "video"] = "image"


@router.post("/upload")
async def upload_basic_asset(file: UploadFile = File(...)) -> dict:
    orig = file.filename or "upload.png"
    ext = Path(orig).suffix.lower()
    if ext not in (ALLOWED_IMAGE_EXTS | ALLOWED_AUDIO_EXTS):
        raise HTTPException(
            status_code=400,
            detail="Unsupported file type. Allowed: JPG, JPEG, PNG, WEBP, MP3, WAV.",
        )

    data = await file.read(MAX_UPLOAD_BYTES + 1)
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="Uploaded file exceeds max allowed size.")

    unique_name = make_unique_filename(orig, fallback_ext=ext)
    dest = resolve_confined_path(uploads_dir(), unique_name)
    dest.write_bytes(data)

    kind = "audio" if ext in ALLOWED_AUDIO_EXTS else "image"
    return {
        "asset_id": unique_name,
        "name": orig,
        "size": len(data),
        "mimeType": file.content_type or ("audio/mpeg" if kind == "audio" else "image/png"),
        "kind": kind,
        "url": f"/storage/uploads/{unique_name}",
    }


@router.post("/generate")
async def generate_basic(payload: BasicGenerateRequest) -> dict:
    ref_paths: list[Path] = []
    if payload.uploadedAssetName:
        try:
            ref = resolve_confined_path(uploads_dir(), Path(payload.uploadedAssetName).name)
            if ref.exists():
                ref_paths.append(ref)
        except ValueError:
            pass

    ratio = "16:9" if payload.aspectRatio == "auto" else payload.aspectRatio
    # Clamp video quality strictly to 480p / 720p / 1080p
    effective_quality = payload.quality
    if payload.mode == "video" and effective_quality not in {"480p", "720p", "1080p"}:
        effective_quality = "1080p"

    async def _job(report: ProgressReporter) -> dict:
        gen_result = await inference_engine.run_generation(
            mode=payload.mode,
            model_id_or_name=payload.model,
            prompt=payload.prompt,
            aspect_ratio=ratio,
            resolution=effective_quality,
            duration_seconds=payload.duration,
            reference_paths=ref_paths,
            audio_on=payload.mode == "video",
            report=report,
        )

        record = {
            "id": f"basic-{uuid.uuid4().hex[:10]}",
            "createdAt": datetime.now(timezone.utc).isoformat(),
            "prompt": payload.prompt,
            "mode": payload.mode,
            "model": payload.model,
            "aspectRatio": payload.aspectRatio,
            "duration": payload.duration,
            "quality": effective_quality,
            "format": payload.format,
            "visualId": gen_result["output_url"],
            "outputUrl": gen_result["output_url"],
            "isUpscaled": effective_quality == "4K",
        }
        history = store.read(HISTORY_KEY, [])
        history = [record, *history][:24]
        store.write(HISTORY_KEY, history)

        return {**gen_result, "record": record}

    job = await job_queue.enqueue("generation", _job)
    return {"job_id": job.job_id, "status": job.status}


@router.post("/upscale")
async def upscale_basic(payload: BasicUpscaleRequest) -> dict:
    target_q = "1080p" if payload.mode == "video" else payload.targetQuality

    async def _job(report: ProgressReporter) -> dict:
        await report(25.0, f"Analyzing frame detail for {target_q}")
        res = await inference_engine.run_generation(
            mode=payload.mode,
            model_id_or_name="sdxl-lightning-fp16" if payload.mode == "image" else "wan-2.1-t2v-1.3b",
            prompt=f"Upscaled master ({target_q})",
            aspect_ratio="16:9",
            resolution=target_q,
            duration_seconds=4,
            report=report,
        )
        return {**res, "targetQuality": target_q}

    job = await job_queue.enqueue("upscale", _job)
    return {"job_id": job.job_id, "status": job.status}


@router.get("/history")
async def list_history() -> list[dict]:
    return store.read(HISTORY_KEY, [])


@router.delete("/history/{record_id}")
async def delete_history_item(record_id: str) -> dict:
    history = [item for item in store.read(HISTORY_KEY, []) if item.get("id") != record_id]
    store.write(HISTORY_KEY, history)
    return {"deleted": record_id}


@router.delete("/history")
async def clear_history() -> dict:
    store.write(HISTORY_KEY, [])
    return {"cleared": True}


@router.get("/download/{job_id}")
async def download_basic_output(job_id: str) -> FileResponse:
    job = job_queue.get_job(job_id)
    if not job or job.get("status") != "completed":
        raise HTTPException(status_code=404, detail="Completed job output not found.")
    out_url = str(job.get("result", {}).get("output_url", ""))
    file_name = Path(out_url).name
    path = resolve_confined_path(outputs_dir(), file_name)
    if not path.exists():
        raise HTTPException(status_code=404, detail="Output file missing on disk.")
    return FileResponse(path, filename=file_name)
