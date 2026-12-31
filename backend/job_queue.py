"""Single-GPU serialized async job queue with WebSocket progress broadcasting.

Ensures concurrent generation/export requests execute one at a time on the GPU
to prevent VRAM exhaustion (OOM), automatically releasing CUDA caches between jobs.
"""

from __future__ import annotations

import asyncio
import gc
import uuid
from collections import defaultdict
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Awaitable, Callable

from fastapi import WebSocket


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def release_gpu_memory() -> None:
    """Safely reclaim Python & PyTorch CUDA memory after each job."""
    gc.collect()
    try:
        import torch  # type: ignore

        if torch.cuda.is_available():
            torch.cuda.empty_cache()
            if hasattr(torch.cuda, "ipc_collect"):
                torch.cuda.ipc_collect()
    except Exception:
        pass


ProgressReporter = Callable[..., Awaitable[None]]
JobHandler = Callable[[ProgressReporter], Awaitable[dict[str, Any]]]


@dataclass
class JobState:
    job_id: str
    kind: str
    status: str = "queued"
    progress: float = 0.0
    stage: str = "Queued"
    queue_position: int = 0
    preview_url: str | None = None
    result: dict[str, Any] = field(default_factory=dict)
    error: str | None = None
    timestamp: str = field(default_factory=utc_now_iso)

    def to_payload(self) -> dict[str, Any]:
        return {
            "job_id": self.job_id,
            "kind": self.kind,
            "status": self.status,
            "progress": round(float(self.progress), 1),
            "stage": self.stage,
            "queue_position": self.queue_position,
            "preview_url": self.preview_url,
            "result": self.result,
            "error": self.error,
            "timestamp": self.timestamp,
        }


class SingleGpuJobQueue:
    """Strict FIFO single-worker queue for GPU workloads + broadcast hub."""

    def __init__(self) -> None:
        self._queue: asyncio.Queue[tuple[str, JobHandler]] = asyncio.Queue()
        self._jobs: dict[str, JobState] = {}
        self._subscribers: dict[str, set[WebSocket]] = defaultdict(set)
        self._worker_task: asyncio.Task[None] | None = None
        self._active_job_id: str | None = None
        self._lock = asyncio.Lock()

    async def start(self) -> None:
        if self._worker_task is None or self._worker_task.done():
            self._worker_task = asyncio.create_task(self._worker_loop(), name="gpu-job-worker")

    async def stop(self) -> None:
        if self._worker_task is not None:
            self._worker_task.cancel()
            try:
                await self._worker_task
            except asyncio.CancelledError:
                pass
            self._worker_task = None

    @property
    def active_job_id(self) -> str | None:
        return self._active_job_id

    @property
    def queue_depth(self) -> int:
        return self._queue.qsize()

    def get_job(self, job_id: str) -> dict[str, Any] | None:
        job = self._jobs.get(job_id)
        return job.to_payload() if job else None

    async def enqueue(self, kind: str, handler: JobHandler, job_id: str | None = None) -> JobState:
        await self.start()
        jid = job_id or f"{kind}-{uuid.uuid4().hex[:12]}"
        position = self._queue.qsize() + (1 if self._active_job_id else 0)
        state = JobState(
            job_id=jid,
            kind=kind,
            status="queued",
            progress=0.0,
            stage="Waiting in GPU queue" if position > 0 else "Queued",
            queue_position=position,
        )
        async with self._lock:
            self._jobs[jid] = state
        await self._queue.put((jid, handler))
        await self._broadcast(state)
        return state

    async def subscribe(self, job_id: str, websocket: WebSocket) -> None:
        await websocket.accept()
        self._subscribers[job_id].add(websocket)
        existing = self._jobs.get(job_id)
        if existing:
            try:
                await websocket.send_json(existing.to_payload())
            except Exception:
                self._subscribers[job_id].discard(websocket)

    def unsubscribe(self, job_id: str, websocket: WebSocket) -> None:
        subs = self._subscribers.get(job_id)
        if subs:
            subs.discard(websocket)
            if not subs:
                self._subscribers.pop(job_id, None)

    async def _broadcast(self, state: JobState) -> None:
        subs = list(self._subscribers.get(state.job_id, set()))
        if not subs:
            return
        payload = state.to_payload()
        stale: list[WebSocket] = []
        for ws in subs:
            try:
                await ws.send_json(payload)
            except Exception:
                stale.append(ws)
        for ws in stale:
            self.unsubscribe(state.job_id, ws)

    async def _update_job(
        self,
        job_id: str,
        *,
        status: str | None = None,
        progress: float | None = None,
        stage: str | None = None,
        preview_url: str | None = None,
        result: dict[str, Any] | None = None,
        error: str | None = None,
    ) -> None:
        state = self._jobs.get(job_id)
        if not state:
            return
        if status is not None:
            state.status = status
        if progress is not None:
            state.progress = max(0.0, min(100.0, progress))
        if stage is not None:
            state.stage = stage
        if preview_url is not None:
            state.preview_url = preview_url
        if result is not None:
            state.result = result
        if error is not None:
            state.error = error
        state.timestamp = utc_now_iso()
        await self._broadcast(state)

    async def _worker_loop(self) -> None:
        while True:
            job_id, handler = await self._queue.get()
            self._active_job_id = job_id

            async def report(
                progress: float,
                stage: str,
                preview_url: str | None = None,
            ) -> None:
                await self._update_job(
                    job_id,
                    status="running",
                    progress=progress,
                    stage=stage,
                    preview_url=preview_url,
                )

            try:
                state = self._jobs.get(job_id)
                if state:
                    state.queue_position = 0
                await self._update_job(job_id, status="running", progress=1.0, stage="Starting job")
                result = await handler(report)
                await self._update_job(
                    job_id,
                    status="completed",
                    progress=100.0,
                    stage="Completed",
                    preview_url=result.get("preview_url") or result.get("output_url"),
                    result=result,
                )
            except asyncio.CancelledError:
                await self._update_job(job_id, status="cancelled", stage="Cancelled")
                raise
            except RuntimeError as exc:
                msg = str(exc)
                if "out of memory" in msg.lower():
                    release_gpu_memory()
                    msg = (
                        "GPU ran out of VRAM during this job. Try a lower resolution (480p), "
                        "enable offloading, or select a smaller Tier 1 model."
                    )
                await self._update_job(job_id, status="failed", stage="Failed", error=msg)
            except Exception as exc:
                await self._update_job(job_id, status="failed", stage="Failed", error=str(exc))
            finally:
                release_gpu_memory()
                self._active_job_id = None
                self._queue.task_done()


job_queue = SingleGpuJobQueue()
