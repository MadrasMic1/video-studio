"""Export Studio API routes (/api/export/*) with FFmpeg rendering & streaming."""

from __future__ import annotations

from pathlib import Path
from typing import Literal

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from backend.config import outputs_dir, resolve_confined_path, sanitize_filename
from backend.ffmpeg_service import export_timeline_ffmpeg
from backend.job_queue import ProgressReporter, job_queue
from backend.routers.editor import EditorClipModel

router = APIRouter(prefix="/api/export", tags=["export"])


class ExportEstimateRequest(BaseModel):
    durationSeconds: float = Field(..., ge=0.4, le=36000)
    bitrateMbps: int = Field(..., ge=2, le=60)
    resolution: Literal["480p", "720p", "1080p", "2K", "4K"] = "1080p"
    format: Literal["MP4 (H.264)", "MP4 (H.265)", "WEBM (VP9)", "MOV (ProRes)"] = "MP4 (H.264)"


class OverlayMeta(BaseModel):
    username: str = "videostudio.ai"
    description: str = ""
    visible: bool = True


class ExportRenderRequest(BaseModel):
    timeline: list[EditorClipModel] = Field(..., min_length=1)
    platform: Literal["custom", "youtube", "instagram", "tiktok"] = "instagram"
    aspectRatio: Literal["16:9", "9:16", "4:5", "1:1", "21:9"] = "9:16"
    format: Literal["MP4 (H.264)", "MP4 (H.265)", "WEBM (VP9)", "MOV (ProRes)", "MP4", "WEBM", "PNG"] = "MP4 (H.264)"
    resolution: Literal["480p", "720p", "1080p", "2K", "4K"] = "1080p"
    bitrateMbps: int = Field(default=12, ge=2, le=60)
    fileName: str = Field(default="video-studio-export", max_length=120)
    exportLocation: str | None = Field(default=None, max_length=240)
    overlay: OverlayMeta = Field(default_factory=OverlayMeta)


@router.post("/estimate")
async def estimate_export(payload: ExportEstimateRequest) -> dict:
    codec_factor = {
        "MP4 (H.264)": 1.0,
        "MP4 (H.265)": 0.72,
        "WEBM (VP9)": 0.68,
        "MOV (ProRes)": 3.2,
    }.get(payload.format, 1.0)
    est_mb = round(((payload.durationSeconds * payload.bitrateMbps) / 8.0) * codec_factor, 1)
    rec_bitrate = {
        "480p": 4,
        "720p": 8,
        "1080p": 14,
        "2K": 24,
        "4K": 40,
    }.get(payload.resolution, 12)
    return {
        "estimated_size_mb": est_mb,
        "recommended_bitrate_mbps": rec_bitrate,
    }


@router.post("/render")
async def render_export(payload: ExportRenderRequest) -> dict:
    safe_name = sanitize_filename(payload.fileName, default="video-studio-export")

    async def _job(report: ProgressReporter) -> dict:
        await report(15.0, f"Preparing {payload.platform} render ({payload.aspectRatio} · {payload.resolution})")
        out_path = await export_timeline_ffmpeg(
            [c.model_dump() for c in payload.timeline],
            aspect_ratio=payload.aspectRatio,
            fmt=payload.format,
            resolution=payload.resolution,
            bitrate_mbps=payload.bitrateMbps,
            file_name=safe_name,
        )
        await report(95.0, "Finalizing export stream", preview_url=f"/storage/outputs/{out_path.name}")
        return {
            "output_path": str(out_path),
            "output_url": f"/storage/outputs/{out_path.name}",
            "download_url": f"/api/export/stream/{safe_name}",
            "file_name": out_path.name,
            "platform": payload.platform,
            "aspect_ratio": payload.aspectRatio,
            "resolution": payload.resolution,
            "format": payload.format,
            "bitrate_mbps": payload.bitrateMbps,
        }

    job = await job_queue.enqueue("export", _job)
    return {"job_id": job.job_id, "status": job.status}


@router.get("/stream/{job_id}")
async def stream_export(job_id: str) -> FileResponse:
    job = job_queue.get_job(job_id)
    if not job or job.get("status") != "completed":
        raise HTTPException(status_code=404, detail="Completed export job not found.")
    file_name = Path(str(job.get("result", {}).get("file_name", ""))).name
    if not file_name:
        raise HTTPException(status_code=404, detail="Export filename unavailable.")
    path = resolve_confined_path(outputs_dir(), file_name)
    if not path.exists():
        raise HTTPException(status_code=404, detail="Exported file not found on disk.")
    return FileResponse(path, filename=file_name)
