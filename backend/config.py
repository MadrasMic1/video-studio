"""Shared path confinement, validation, and standardized directory helpers."""

from __future__ import annotations

import os
import re
import uuid
from pathlib import Path
from typing import Final

# Resolve project root as parent of /backend
BACKEND_DIR: Final[Path] = Path(__file__).resolve().parent
PROJECT_ROOT: Final[Path] = BACKEND_DIR.parent

MODELS_DIR: Final[Path] = Path(os.getenv("STUDIO_MODELS_DIR", str(PROJECT_ROOT / "models"))).resolve()
STORAGE_DIR: Final[Path] = Path(os.getenv("STUDIO_STORAGE_DIR", str(PROJECT_ROOT / "storage"))).resolve()

MODEL_SUBDIRS: Final[tuple[str, ...]] = (
    "video",
    "image",
    "vae",
    "text_encoders",
    "loras",
)

STORAGE_SUBDIRS: Final[tuple[str, ...]] = (
    "uploads",
    "outputs",
    "state",
)

ALLOWED_IMAGE_EXTS: Final[frozenset[str]] = frozenset({".jpg", ".jpeg", ".png", ".webp"})
ALLOWED_AUDIO_EXTS: Final[frozenset[str]] = frozenset({".mp3", ".wav"})
ALLOWED_VIDEO_EXTS: Final[frozenset[str]] = frozenset({".mp4", ".webm", ".mov", ".mkv"})
ALLOWED_UPLOAD_EXTS: Final[frozenset[str]] = ALLOWED_IMAGE_EXTS | ALLOWED_AUDIO_EXTS | ALLOWED_VIDEO_EXTS

MAX_UPLOAD_BYTES: Final[int] = int(os.getenv("STUDIO_MAX_UPLOAD_MB", "250")) * 1024 * 1024

_SAFE_SLUG_RE = re.compile(r"[^a-zA-Z0-9._-]+")


def ensure_directories() -> None:
    """Create standardized model and storage directory layout idempotently."""
    for sub in MODEL_SUBDIRS:
        (MODELS_DIR / sub).mkdir(parents=True, exist_ok=True)
    for sub in STORAGE_SUBDIRS:
        (STORAGE_DIR / sub).mkdir(parents=True, exist_ok=True)


def sanitize_filename(name: str, default: str = "studio-file") -> str:
    """Strip unsafe path characters and keep a clean allowlisted slug."""
    base = Path(name).name  # drop any directory prefix
    cleaned = _SAFE_SLUG_RE.sub("-", base).strip(".-_")
    return cleaned[:100] or default


def make_unique_filename(original_name: str, fallback_ext: str = ".bin") -> str:
    """Generate a collision-free filename preserving a sanitized extension."""
    ext = Path(original_name).suffix.lower()
    if not ext or not re.fullmatch(r"\.[a-z0-9]{1,6}", ext):
        ext = fallback_ext
    stem = sanitize_filename(Path(original_name).stem, default="asset")
    return f"{stem}-{uuid.uuid4().hex[:10]}{ext}"


def resolve_confined_path(base_dir: Path, relative_or_name: str) -> Path:
    """Resolve a path and strictly enforce that it stays inside base_dir."""
    base_resolved = base_dir.resolve()
    candidate = (base_resolved / relative_or_name).resolve()
    if candidate == base_resolved:
        raise ValueError("Path must point to a file or subdirectory inside base directory.")
    try:
        candidate.relative_to(base_resolved)
    except ValueError as exc:
        raise ValueError("Invalid path: escapes allowed directory.") from exc
    return candidate


def uploads_dir() -> Path:
    ensure_directories()
    return STORAGE_DIR / "uploads"


def outputs_dir() -> Path:
    ensure_directories()
    return STORAGE_DIR / "outputs"


def state_dir() -> Path:
    ensure_directories()
    return STORAGE_DIR / "state"
