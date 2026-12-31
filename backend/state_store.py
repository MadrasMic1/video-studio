"""Thread-safe JSON persistence store confined to ./storage/state/."""

from __future__ import annotations

import json
import threading
from pathlib import Path
from typing import Any

from backend.config import resolve_confined_path, state_dir


class JsonStateStore:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._base: Path = state_dir()

    def _path(self, name: str) -> Path:
        return resolve_confined_path(self._base, f"{name}.json")

    def read(self, name: str, default: Any) -> Any:
        path = self._path(name)
        with self._lock:
            if not path.exists():
                return default
            try:
                return json.loads(path.read_text(encoding="utf-8"))
            except Exception:
                return default

    def write(self, name: str, value: Any) -> None:
        path = self._path(name)
        tmp = path.with_suffix(".json.tmp")
        payload = json.dumps(value, indent=2, ensure_ascii=False)
        with self._lock:
            tmp.write_text(payload, encoding="utf-8")
            tmp.replace(path)


store = JsonStateStore()
