"""Main FastAPI application entry point for the Video Studio local backend.

Run locally:
    uvicorn backend.main:app --host 127.0.0.1 --port 8000 --reload
"""

from __future__ import annotations

import os
from contextlib import asynccontextmanager
from typing import AsyncIterator

from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

from backend.config import ensure_directories, outputs_dir, resolve_confined_path, uploads_dir
from backend.job_queue import job_queue
from backend.routers import basic, editor, export, pro, setup, system


def _allowed_origins() -> list[str]:
    env_val = os.getenv("ALLOWED_ORIGINS", "").strip()
    if env_val:
        return [o.strip() for o in env_val.split(",") if o.strip()]
    return [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ]


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    ensure_directories()
    await job_queue.start()
    try:
        yield
    finally:
        await job_queue.stop()


app = FastAPI(
    title="Video Studio Local Backend",
    version="1.0.0",
    description="Local open-source video/image generation, FFmpeg editing, and hardware profiling backend.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins(),
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization", "X-Requested-With"],
)

# Register section routers
app.include_router(system.router)
app.include_router(setup.router)
app.include_router(basic.router)
app.include_router(pro.router)
app.include_router(editor.router)
app.include_router(export.router)


@app.get("/storage/uploads/{file_name}")
async def serve_upload(file_name: str) -> FileResponse:
    try:
        path = resolve_confined_path(uploads_dir(), file_name)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    if not path.is_file():
        raise HTTPException(status_code=404, detail="Upload not found.")
    return FileResponse(path)


@app.get("/storage/outputs/{file_name}")
async def serve_output(file_name: str) -> FileResponse:
    try:
        path = resolve_confined_path(outputs_dir(), file_name)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    if not path.is_file():
        raise HTTPException(status_code=404, detail="Output not found.")
    return FileResponse(path)


@app.websocket("/ws/jobs/{job_id}")
async def websocket_job_progress(websocket: WebSocket, job_id: str) -> None:
    await job_queue.subscribe(job_id, websocket)
    try:
        while True:
            # Keep connection alive; ignore unexpected client messages cleanly
            await websocket.receive_text()
    except WebSocketDisconnect:
        job_queue.unsubscribe(job_id, websocket)
    except Exception:
        job_queue.unsubscribe(job_id, websocket)


@app.get("/")
async def root() -> dict:
    return {
        "service": "Video Studio Local Backend",
        "version": "1.0.0",
        "docs": "/docs",
        "health": "/api/system/health",
    }
