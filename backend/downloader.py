"""Smart Hugging Face model downloader with resume support and progress tracking."""

from __future__ import annotations

import asyncio
import os
import shutil
from pathlib import Path
from typing import Any

from backend.config import MODELS_DIR, resolve_confined_path
from backend.hardware_profiler import load_model_registry
from backend.job_queue import ProgressReporter

# In-memory download percentage map shared with hardware_profiler endpoint
download_progress_map: dict[str, float] = {}


def _find_model_entry(model_id: str) -> dict[str, Any] | None:
    for entry in load_model_registry():
        if entry.get("id") == model_id:
            return entry
    return None


def _get_target_dir(entry: dict[str, Any]) -> Path:
    subdir = entry.get("local_subdir") or f"{entry.get('type', 'video')}/{entry['id']}"
    target = resolve_confined_path(MODELS_DIR, subdir)
    target.mkdir(parents=True, exist_ok=True)
    return target


async def download_model_async(
    model_id: str,
    report: ProgressReporter,
) -> dict[str, Any]:
    """Download an allowlisted registry model from Hugging Face with resume support."""
    entry = _find_model_entry(model_id)
    if entry is None:
        raise ValueError(f"Unknown model ID: {model_id}")

    repo_id = entry.get("hf_repo", "")
    if not repo_id:
        raise ValueError(f"Model {model_id} has no configured Hugging Face repository.")

    target_dir = _get_target_dir(entry)
    download_progress_map[model_id] = 1.0
    await report(2.0, f"Preparing download for {entry['name']}")

    try:
        from huggingface_hub import hf_hub_download, snapshot_download  # type: ignore
    except ImportError as exc:
        raise RuntimeError(
            "huggingface_hub is not installed. Run install.py to set up dependencies."
        ) from exc

    hf_token = os.getenv("HF_TOKEN") or None
    required_files: list[str] = entry.get("required_files") or []

    def _run_download() -> str:
        if required_files:
            last_path = ""
            for fname in required_files:
                # Reject path traversal in registry filenames defensively
                safe_name = Path(fname).name
                last_path = hf_hub_download(
                    repo_id=repo_id,
                    filename=safe_name,
                    local_dir=str(target_dir),
                    token=hf_token,
                )
            return last_path
        return snapshot_download(
            repo_id=repo_id,
            local_dir=str(target_dir),
            token=hf_token,
            ignore_patterns=["*.md", "*.txt", "*.png", "*.jpg"],
        )

    loop = asyncio.get_running_loop()
    task = loop.run_in_executor(None, _run_download)

    # Emit heartbeat progress while blocking download runs in thread pool
    pct = 5.0
    while not task.done():
        await asyncio.sleep(0.8)
        if not task.done():
            pct = min(92.0, pct + 3.5)
            download_progress_map[model_id] = round(pct, 1)
            await report(pct, f"Downloading {entry['name']} from {repo_id}")

    local_path = await task
    download_progress_map[model_id] = 100.0
    await report(100.0, f"Installed {entry['name']}")

    return {
        "model_id": model_id,
        "name": entry["name"],
        "repo_id": repo_id,
        "local_dir": str(target_dir),
        "downloaded_path": local_path,
        "installed": True,
    }


def delete_model_files(model_id: str) -> bool:
    entry = _find_model_entry(model_id)
    if entry is None:
        raise ValueError(f"Unknown model ID: {model_id}")
    subdir = entry.get("local_subdir")
    if not subdir:
        return False
    target = resolve_confined_path(MODELS_DIR, subdir)
    if target.exists():
        shutil.rmtree(target)
        download_progress_map.pop(model_id, None)
        return True
    return False
