#!/usr/bin/env python3
"""
One-command installer & smart model downloader for Video Studio.

Features:
1. Detects Python 3.10+, creates/reuses an isolated `.venv` virtual environment.
2. Detects NVIDIA CUDA toolkit/driver via `nvidia-smi` and selects matching PyTorch wheels.
3. Installs FastAPI backend dependencies + Diffusers/Transformers/Accelerate stack.
4. Verifies FFmpeg availability (prints install guidance if missing).
5. Initializes standardized directories under `./models/` and `./storage/`.
6. Runs `backend/hardware_profiler.py` to scan CPU, RAM, GPU/VRAM, and disk space.
7. Prompts user (or uses `--yes` / `--skip-models`) to download compatible/recommended
   models from Hugging Face into standardized paths with resume support.
"""

from __future__ import annotations

import argparse
import os
import platform
import shutil
import subprocess
import sys
from pathlib import Path
from typing import List, Optional, Tuple

ROOT_DIR = Path(__file__).resolve().parent
VENV_DIR = ROOT_DIR / ".venv"
REQUIREMENTS_FILE = ROOT_DIR / "backend" / "requirements.txt"

MODEL_DIRS = [
    ROOT_DIR / "models" / "video",
    ROOT_DIR / "models" / "image",
    ROOT_DIR / "models" / "vae",
    ROOT_DIR / "models" / "text_encoders",
    ROOT_DIR / "models" / "loras",
]

STORAGE_DIRS = [
    ROOT_DIR / "storage" / "uploads",
    ROOT_DIR / "storage" / "outputs",
    ROOT_DIR / "storage" / "state",
]


def _print_header(title: str) -> None:
    print(f"\n{'=' * 68}")
    print(f"  {title}")
    print(f"{'=' * 68}")


def _venv_python() -> Path:
    if platform.system() == "Windows":
        return VENV_DIR / "Scripts" / "python.exe"
    return VENV_DIR / "bin" / "python"


def _run_cmd(args: List[str], check: bool = True, capture: bool = False) -> subprocess.CompletedProcess:
    return subprocess.run(
        args,
        cwd=str(ROOT_DIR),
        check=check,
        shell=False,
        text=True,
        capture_output=capture,
    )


def ensure_python_version() -> None:
    if sys.version_info < (3, 10):
        print(
            f"[ERROR] Python 3.10+ is required. Detected Python "
            f"{sys.version_info.major}.{sys.version_info.minor}.{sys.version_info.micro}."
        )
        sys.exit(1)
    print(f"[OK] Python {platform.python_version()} detected.")


def ensure_directories() -> None:
    for path in [*MODEL_DIRS, *STORAGE_DIRS]:
        path.mkdir(parents=True, exist_ok=True)
    print("[OK] Standardized ./models and ./storage directories ready.")


def ensure_venv() -> Path:
    py_path = _venv_python()
    if not py_path.exists():
        print(f"[INFO] Creating virtual environment at {VENV_DIR}...")
        _run_cmd([sys.executable, "-m", "venv", str(VENV_DIR)])
    print(f"[OK] Using virtual environment Python: {py_path}")
    return py_path


def detect_cuda_version() -> Tuple[Optional[str], Optional[str]]:
    """Return (cuda_version_str, pytorch_index_url) or (None, None) for CPU."""
    nvidia_smi = shutil.which("nvidia-smi")
    if not nvidia_smi:
        return None, None
    try:
        proc = _run_cmd([nvidia_smi], check=False, capture=True)
        if proc.returncode != 0 or not proc.stdout:
            return None, None
        for line in proc.stdout.splitlines():
            if "CUDA Version:" in line:
                cuda_str = line.split("CUDA Version:")[-1].strip().split()[0]
                parts = cuda_str.split(".")
                major = int(parts[0])
                minor = int(parts[1]) if len(parts) > 1 else 0
                if (major, minor) >= (12, 4):
                    return cuda_str, "https://download.pytorch.org/whl/cu124"
                if (major, minor) >= (12, 1):
                    return cuda_str, "https://download.pytorch.org/whl/cu121"
                if (major, minor) >= (11, 8):
                    return cuda_str, "https://download.pytorch.org/whl/cu118"
                return cuda_str, "https://download.pytorch.org/whl/cu118"
    except Exception:
        return None, None
    return None, None


def install_dependencies(py_path: Path, skip_ml: bool = False) -> None:
    _print_header("Step 1/4: Dependency Check & Auto-Install")

    print("[INFO] Upgrading pip...")
    _run_cmd([str(py_path), "-m", "pip", "install", "--upgrade", "pip", "wheel"])

    if not REQUIREMENTS_FILE.exists():
        print(f"[ERROR] Missing {REQUIREMENTS_FILE}")
        sys.exit(1)

    print("[INFO] Installing core backend dependencies...")
    _run_cmd([str(py_path), "-m", "pip", "install", "-r", str(REQUIREMENTS_FILE)])

    if skip_ml:
        print("[INFO] Skipping PyTorch/Diffusers installation (--skip-ml).")
        return

    cuda_ver, index_url = detect_cuda_version()
    if cuda_ver and index_url:
        print(f"[OK] NVIDIA CUDA {cuda_ver} detected -> installing PyTorch from {index_url}")
        _run_cmd([
            str(py_path), "-m", "pip", "install",
            "torch", "torchvision", "torchaudio",
            "--index-url", index_url,
        ])
    else:
        print("[INFO] No NVIDIA CUDA detected -> installing CPU-only PyTorch wheel.")
        _run_cmd([
            str(py_path), "-m", "pip", "install",
            "torch", "torchvision", "torchaudio",
            "--index-url", "https://download.pytorch.org/whl/cpu",
        ])

    print("[INFO] Installing Diffusers, Transformers, Accelerate, Safetensors & Hugging Face Hub...")
    _run_cmd([
        str(py_path), "-m", "pip", "install",
        "diffusers>=0.32.0",
        "transformers>=4.46.0",
        "accelerate>=1.0.0",
        "safetensors>=0.4.5",
        "sentencepiece>=0.2.0",
        "huggingface_hub>=0.26.0",
    ])


def check_ffmpeg() -> None:
    _print_header("Step 2/4: FFmpeg Check")
    ffmpeg_bin = shutil.which("ffmpeg")
    if ffmpeg_bin:
        proc = _run_cmd([ffmpeg_bin, "-version"], check=False, capture=True)
        first_line = (proc.stdout or "").splitlines()[0] if proc.stdout else "FFmpeg installed"
        print(f"[OK] {first_line}")
    else:
        print("[WARN] FFmpeg was not found on PATH. Video Editor/Export rendering requires FFmpeg.")
        system = platform.system()
        if system == "Windows":
            print("       Install via: winget install Gyan.FFmpeg")
        elif system == "Darwin":
            print("       Install via: brew install ffmpeg")
        else:
            print("       Install via: sudo apt update && sudo apt install -y ffmpeg")


def run_hardware_scan(py_path: Path) -> dict:
    _print_header("Step 3/4: Hardware Scan & Model Compatibility")
    script = (
        "import json, sys; sys.path.insert(0, '.'); "
        "from backend.hardware_profiler import get_hardware_and_models; "
        "print(json.dumps(get_hardware_and_models()))"
    )
    proc = _run_cmd([str(py_path), "-c", script], check=True, capture=True)
    import json

    payload = json.loads(proc.stdout.strip().splitlines()[-1])
    hw = payload["hardware"]
    models = payload["models"]

    print(f"  CPU:       {hw['cpu_model']} ({hw['physical_cores']} cores / {hw['logical_threads']} threads)")
    print(f"  RAM:       {hw['ram_available_gb']} GB free / {hw['ram_total_gb']} GB total")
    print(f"  GPU:       {hw['gpu_name']} ({hw['vram_total_gb']} GB VRAM, CUDA: {hw['cuda_version'] or 'N/A'})")
    print(f"  Disk Free: {hw['disk_free_gb']} GB")
    print(f"  Tier:      Tier {hw['tier']}")

    print("\n  Model Compatibility Registry:")
    print(f"  {'#':<3} {'Status':<14} {'Type':<6} {'Name':<36} {'Size':<8} {'Notes'}")
    print(f"  {'-' * 100}")
    for idx, m in enumerate(models, start=1):
        if m["installed"]:
            status = "INSTALLED"
        elif m["recommended"]:
            status = "RECOMMENDED"
        elif m["compatible"]:
            status = "COMPATIBLE"
        else:
            status = "UNSUPPORTED"
        note = m["disabled_reason"] or ""
        print(f"  {idx:<3} {status:<14} {m['type']:<6} {m['name']:<36} {m['disk_size_gb']:>5.1f}GB  {note}")
    return payload


def prompt_and_download_models(
    py_path: Path,
    payload: dict,
    auto_yes: bool = False,
    skip_models: bool = False,
) -> None:
    _print_header("Step 4/4: Automatic Model Download & Placement")
    if skip_models:
        print("[INFO] Skipping model downloads (--skip-models). You can download later via /api/setup/download.")
        return

    models = payload["models"]
    recommended = [m for m in models if m["recommended"] and m["compatible"] and not m["installed"]]
    compatible_indices = {i for i, m in enumerate(models, start=1) if m["compatible"]}

    if not recommended:
        print("[OK] All recommended models are already installed or no compatible models match this machine.")
        return

    total_gb = sum(float(m["disk_size_gb"]) for m in recommended)
    print("Recommended models to download:")
    for m in recommended:
        print(f"  - {m['name']} ({m['disk_size_gb']} GB)")
    print(f"Total estimated download: {total_gb:.1f} GB")

    selected_ids: List[str] = []
    if auto_yes:
        selected_ids = [m["id"] for m in recommended]
    else:
        raw = input(
            "\nPress Enter to download RECOMMENDED models, enter comma-separated model #s, "
            "or type 'skip': "
        ).strip()
        if raw.lower() == "skip":
            print("[INFO] Model downloads skipped.")
            return
        if not raw:
            selected_ids = [m["id"] for m in recommended]
        else:
            for token in raw.split(","):
                token = token.strip()
                if not token.isdigit():
                    continue
                idx = int(token)
                if idx not in compatible_indices:
                    print(f"[SKIP] Model #{idx} is incompatible with your hardware.")
                    continue
                selected_ids.append(models[idx - 1]["id"])

    if not selected_ids:
        print("[INFO] No models selected for download.")
        return

    import json

    dl_script = (
        "import json, sys; sys.path.insert(0, '.'); "
        "from huggingface_hub import hf_hub_download, snapshot_download; "
        "from backend.config import MODELS_DIR, resolve_confined_path; "
        "from backend.hardware_profiler import load_registry; "
        "ids = json.loads(sys.argv[1]); "
        "token = __import__('os').environ.get('HF_TOKEN') or None; "
        "reg = {m['id']: m for m in load_registry()}; "
        "\nfor mid in ids:\n"
        "    m = reg.get(mid)\n"
        "    if not m: continue\n"
        "    target = resolve_confined_path(MODELS_DIR, m['local_subdir'])\n"
        "    target.mkdir(parents=True, exist_ok=True)\n"
        "    print(f'[DOWNLOAD] {m[\"name\"]} ({m[\"hf_repo\"]}) -> {target}')\n"
        "    req = m.get('required_files') or []\n"
        "    if req:\n"
        "        for fn in req:\n"
        "            hf_hub_download(repo_id=m['hf_repo'], filename=fn, local_dir=str(target), token=token, resume_download=True)\n"
        "    else:\n"
        "        snapshot_download(repo_id=m['hf_repo'], local_dir=str(target), token=token, resume_download=True)\n"
        "    print(f'[DONE] {m[\"name\"]}')\n"
    )
    print("\n[INFO] Starting Hugging Face downloads (resume enabled)...")
    try:
        _run_cmd([str(py_path), "-c", dl_script, json.dumps(selected_ids)], check=True)
    except subprocess.CalledProcessError:
        print(
            "[WARN] One or more downloads failed (network error or gated Hugging Face repo). "
            "Set HF_TOKEN in your environment and re-run install.py to resume."
        )


def print_launch_instructions(py_path: Path) -> None:
    _print_header("Setup Complete")
    uvicorn_cmd = (
        f'"{py_path}" -m uvicorn backend.main:app --host 127.0.0.1 --port 8000'
        if platform.system() == "Windows"
        else f"{py_path} -m uvicorn backend.main:app --host 127.0.0.1 --port 8000"
    )
    print("Start the local Video Studio backend server with:")
    print(f"\n  {uvicorn_cmd}\n")
    print("API docs:  http://127.0.0.1:8000/docs")
    print("Health:    http://127.0.0.1:8000/api/system/health")
    print("Models:    http://127.0.0.1:8000/api/system/hardware-and-models\n")


def main() -> None:
    parser = argparse.ArgumentParser(description="Video Studio local backend installer.")
    parser.add_argument("--yes", "-y", action="store_true", help="Auto-confirm recommended model downloads.")
    parser.add_argument("--skip-models", action="store_true", help="Skip downloading Hugging Face models.")
    parser.add_argument("--skip-ml", action="store_true", help="Skip installing PyTorch/Diffusers packages.")
    args = parser.parse_args()

    os.chdir(ROOT_DIR)
    ensure_python_version()
    ensure_directories()
    py_path = ensure_venv()
    install_dependencies(py_path, skip_ml=args.skip_ml)
    check_ffmpeg()
    payload = run_hardware_scan(py_path)
    prompt_and_download_models(
        py_path,
        payload,
        auto_yes=args.yes,
        skip_models=args.skip_models,
    )
    print_launch_instructions(py_path)


if __name__ == "__main__":
    main()
