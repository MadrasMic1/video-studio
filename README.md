# Video Studio

A local-first web application for AI-assisted image and video generation, multi-track browser-based editing (**CutStudio**), and platform-aware social export previews.

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Zustand, HTML5 `<canvas>`, Web Audio API
- **Local Backend:** Python 3.10+, FastAPI, Uvicorn, WebSockets, FFmpeg, Hugging Face Hub, PyTorch / Diffusers
- **Workspaces:** **Basic**, **Pro (Cinema Studio)**, **Editor (CutStudio)**, and **Export**

> **Project Status Note:** The frontend workspaces and CutStudio editor run directly in the browser today. The local Python backend under `backend/` is currently being completed according to [`docs/BACKEND_PLAN.md`](docs/BACKEND_PLAN.md). See [Current Known Limitations](#current-known-limitations) below before running model downloads or generation jobs.

---

## Features at a Glance

- **Basic Studio:** Image/Video prompt studio with reference uploads (`JPG`/`PNG`/`MP3`/`WAV`), hardware-aware model selection, aspect ratio & quality presets, live preview monitor, and local iteration history drawer.
- **Pro (Cinema Studio):** Directing workspace with a floating composer dock, compiled prompt engine, projects/favorites, and five interactive modals (`Elements & References` + Character Sheet Builder, `Film setup`, `Camera`, `Color palette`, `Lighting`).
- **Editor (CutStudio):** DaVinci Resolve-style Edit page inside the Editor tab with multi-track video/audio timelines (`V2`/`V1`/`A1`/`A2`), Media Pool with bins & hover-scrub, Effects/Transitions/Titles/Generators, Source & Timeline canvas viewers with on-canvas transform gizmos, Inspector with scrubbable numeric controls, Web Audio mixer with live meters, and undo/redo transactions.
- **Export:** Platform presets (`Custom Export`, `YouTube`, `Instagram`, `TikTok`), aspect ratios, codec/bitrate settings, live social UI safe-zone overlays, folder picker, and file export controls.
- **Hardware Profiler:** Detects CPU, RAM, NVIDIA GPU/VRAM/CUDA (`pynvml` / `torch`), free disk space, and FFmpeg availability to mark incompatible models as disabled.

---

## Prerequisites

### Frontend (Browser App)
- **Node.js** 18+ (20+ recommended) and **npm**

### Local Python Backend (Optional Today, Required for Local Server/FFmpeg)
- **Python** 3.10 or newer
- **FFmpeg** on your system `PATH`
  - **Windows:** `winget install Gyan.FFmpeg`
  - **macOS:** `brew install ffmpeg`
  - **Ubuntu / Debian:** `sudo apt update && sudo apt install -y ffmpeg`
- **GPU (Optional for local AI inference):** NVIDIA GPU with up-to-date drivers and CUDA support for PyTorch CUDA wheels. Without an NVIDIA GPU, the installer selects CPU-only PyTorch wheels.

---

## Installation Guide

### 1. Clone the Repository

```bash
git clone <your-repo-url>
cd <repo-folder>
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` if you want to customize local settings:

```bash
# Linux / macOS
cp .env.example .env

# Windows (PowerShell)
Copy-Item .env.example .env
```

Key variables in `.env.example`:

| Variable | Default / Example | Purpose |
| --- | --- | --- |
| `VITE_API_BASE_URL` | `http://127.0.0.1:8000` | URL the frontend uses to reach the local FastAPI backend |
| `ALLOWED_ORIGINS` | `http://localhost:3000,http://127.0.0.1:3000` | Allowed CORS origins for the backend |
| `HF_TOKEN` | *(empty)* | Optional Hugging Face token (only needed for gated models) |
| `COMFYUI_URL` | *(empty)* | Optional headless ComfyUI server URL |
| `STUDIO_MODELS_DIR` | `./models` | Directory where downloaded model weights are stored |
| `STUDIO_STORAGE_DIR` | `./storage` | Directory for uploads, rendered outputs, and backend state |

> Never commit real API keys or tokens. Keep secrets in your local `.env` or environment variables only.

### 3. Install & Run the Frontend

```bash
npm install
npm run dev
```

Open **`http://localhost:3000`** in your browser.

Useful frontend commands:

```bash
npm run build    # Build production bundle into dist/
npm run preview  # Preview the built dist/ bundle locally
npm run lint     # Type-check with TypeScript (tsc --noEmit)
```

---

### 4. Set Up the Local Python Backend

The repository includes one-command setup scripts that create an isolated `.venv` virtual environment, detect CUDA via `nvidia-smi`, install matching PyTorch wheels and Python packages, check FFmpeg, create `./models/` and `./storage/` folders, and run a hardware scan.

#### Linux / macOS

```bash
chmod +x setup.sh
./setup.sh --skip-models
```

#### Windows

```bat
setup.bat --skip-models
```

#### Direct Python Installer Flags

You can also invoke `install.py` directly:

```bash
python3 install.py --skip-models   # Install env + deps + hardware scan (skip model downloads)
python3 install.py --skip-ml       # Core FastAPI server only (skip PyTorch/Diffusers)
python3 install.py --yes           # Auto-confirm recommended model downloads
```

### 5. Start the Local Backend Server

#### Linux / macOS

```bash
.venv/bin/python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

#### Windows

```bat
.venv\Scripts\python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

Once running, check these endpoints:

- **Health Check:** `http://127.0.0.1:8000/api/system/health`
- **Hardware & Models:** `http://127.0.0.1:8000/api/system/hardware-and-models`
- **Interactive API Docs:** `http://127.0.0.1:8000/docs`

> **Note on Port:** The current backend code defaults to port **`8000`** (with the Vite dev server on **`3000`**). The planned Phase 1 backend overhaul in [`docs/BACKEND_PLAN.md`](docs/BACKEND_PLAN.md) consolidates everything onto a single default port **`1993`** (configurable via `PORT`).

---

## Directory Layout

```text
.
├── index.html
├── package.json
├── .env.example
├── install.py                  # Python virtual env, CUDA/Torch, FFmpeg & model installer
├── setup.sh / setup.bat        # OS launcher wrappers for install.py
├── src/
│   ├── App.tsx                 # Root app shell & tab navigation
│   ├── components/             # Basic, Pro, Editor host, Export, TopNav, History
│   ├── cutstudio/              # DaVinci-style Edit Page (store, canvas, audio engine)
│   ├── data/                   # Presets & cinema configuration options
│   ├── hooks/                  # useHardwareModels (with Tier 1 offline fallback)
│   ├── services/               # studioApi REST/WebSocket client
│   └── types/                  # Shared TypeScript interfaces
├── backend/
│   ├── main.py                 # FastAPI entrypoint, CORS, /storage, /ws/jobs/{job_id}
│   ├── config.py               # Directory layout & path confinement helpers
│   ├── hardware_profiler.py    # CPU, RAM, GPU/VRAM/CUDA, disk & FFmpeg detection
│   ├── model_registry.json     # Model metadata & hardware tier rules
│   ├── downloader.py           # Hugging Face downloader
│   ├── inference_engine.py     # Modular inference backend
│   ├── ffmpeg_service.py       # Safe subprocess FFmpeg pipeline
│   ├── job_queue.py            # Single-GPU FIFO async queue & WS broadcasts
│   ├── state_store.py          # JSON persistence store (./storage/state)
│   ├── requirements.txt        # Backend Python dependencies
│   ├── API_CONTRACT.md         # Frontend-to-backend API contract
│   └── routers/                # system, setup, basic, pro, editor, export
├── docs/
│   ├── BACKEND_SPEC.md         # Backend completion specification
│   └── BACKEND_PLAN.md         # Phase 0 audit, verified model table & roadmap
└── PROJECT_DOCUMENTATION.md    # Detailed overview of all 4 workspaces
```

---

## Troubleshooting

- **Frontend says backend offline / uses Reference Tier 1 profile:** Make sure the FastAPI server is running and `VITE_API_BASE_URL` in `.env` matches its host and port (`http://127.0.0.1:8000` currently). Restart `npm run dev` after editing `.env`.
- **`ffmpeg` not found:** Install FFmpeg using `winget`, `brew`, or `apt`, then reopen your terminal so `PATH` updates and verify with `ffmpeg -version`.
- **No NVIDIA GPU detected:** Check your drivers with `nvidia-smi`. The installer automatically falls back to CPU-only PyTorch when CUDA isn't detected.
- **Permission error on `./setup.sh`:** Run `chmod +x setup.sh` first.
- **Slow or failed Hugging Face downloads:** Ensure you have enough free disk space and check whether a model is gated (requires `HF_TOKEN` and license acceptance on Hugging Face). See the verified model table in [`docs/BACKEND_PLAN.md`](docs/BACKEND_PLAN.md).

---

## Current Known Limitations

These items are documented in full in [`docs/BACKEND_PLAN.md`](docs/BACKEND_PLAN.md) and scheduled for upcoming backend phases:

- Pass `--skip-models` when running `install.py` right now: the model-download snippet in `install.py` currently has an import mismatch (`load_registry` instead of `load_model_registry`).
- Basic and Pro generation in the frontend currently use browser-side preview simulation rather than calling the local backend endpoints.
- Several entries in `backend/model_registry.json` are being updated to match verified Hugging Face repositories, sizes, licenses, and gated flags (see Section 5 of `docs/BACKEND_PLAN.md`).
- `ExportWorkspace` currently reads the legacy `EditorClip[]` sequence from `App.tsx`, not the CutStudio Zustand multi-track timeline.
- Server-side `backend/routers/basic.py` `/upscale` and `backend/inference_engine.py` preview fallback are not yet wired to real upscaling/inference adapters.

---

## Documentation

- [`PROJECT_DOCUMENTATION.md`](PROJECT_DOCUMENTATION.md) — Detailed walkthrough of **Basic**, **Pro**, **Editor (CutStudio)**, **Export**, Hardware Profiler, and Backend modules.
- [`backend/API_CONTRACT.md`](backend/API_CONTRACT.md) — REST & WebSocket endpoint reference.
- [`docs/BACKEND_SPEC.md`](docs/BACKEND_SPEC.md) — Preserved specification for completing the backend.
- [`docs/BACKEND_PLAN.md`](docs/BACKEND_PLAN.md) — Phase 0 code audit, doc-vs-code disagreements, verified model table, risks, and Phase 1–9 implementation roadmap.
