# Video Studio — Backend Specification

> **Note:** Sections below the truncation marker were summarized during context compaction and are **not** reproduced verbatim. To keep a 100% byte-exact archive of your original prompt, paste the full original specification text over this notice.

## Preserved Verbatim Prompt Text

Use this prompt to build a backend code do not change anything on frontend:

You are completing the backend of "Video Studio". Read PROJECT_DOCUMENTATION.md, backend/API_CONTRACT.md and the actual frontend and backend code. Where they disagree, trust the code and tell me.

## GOAL
All four sections (Basic, Pro, Editor, Export) work with real processing, not simulated results. The app installs with one command, detects the hardware, then recommends, downloads, installs and loads suitable AI models without manual setup. After all tests pass, it is packaged as a Docker image.

DEFAULT PORT: 1993 everywhere (UI, API, WebSocket, installers, Docker, docs). Allow override through PORT. FastAPI serves the built frontend, /api, /ws and media from this single port. Use relative URLs, never a hardcoded localhost.

## RULES
- First audit which backend modules are real, partial or stubs. Extend working code; do not rewrite it
- Do not change the existing UI design or editing behaviour. The only new UI is the setup screen, an optional login screen, and loading, error and cancel states
- Never return fake output or report success for something that did not run. If no model can run, show a clear reason. Demo visuals must be labelled "Demo"
- Stack: Python, FastAPI, SQLite, FFmpeg, PyTorch/Diffusers, and GGUF or headless ComfyUI only where a model requires it. No paid API or cloud service
- Single user or one trusted team; no multi-user accounts
- Pin dependency versions

## 1. INSTALLER
- setup.bat (Windows) and setup.sh (Linux/macOS) start everything; install.py does the work
- Automatically install an isolated Python environment, the correct PyTorch build for the GPU, FFmpeg, and frontend dependencies, then build the frontend
- Do not silently install GPU drivers. If one is missing or too old, explain what is needed and give the official link
- Safe to run again: resume or repair, never start over unnecessarily
- Start the app and open http://localhost:1993. Also provide start, stop, update and uninstall scripts

## 2. HARDWARE DETECTION AND AUTOMATIC MODELS
- Detect OS, CPU, RAM, GPU, total and free VRAM, driver/CUDA, and free disk space. In Docker, use the container's real limits
- Verify ever...

---

## Remaining Specification Scope (Truncated During Context Compaction)

> The remainder (~5,964 bytes) of the original message was truncated during session compaction. The Phase 0 audit and plan in `docs/BACKEND_PLAN.md` covers all referenced areas:
> - Model capability metadata, compatibility checks, download resume/checksum verification, and automatic selection
> - SQLite persistence & job queue (restart recovery, cancellation, retries, WebSocket events)
> - Basic section real processing (generation, real upscale, upload, history, download)
> - Pro section real processing (compiled prompt, `@elements` / reference conditioning, character sheet builder, CRUD, projects)
> - Editor section persistence, media probing (`ffprobe`), proxies, and server-side FFmpeg operations
> - Export section compositor/audio sync/codecs/formats/safe zones/file streaming
> - Security (`APP_PASSWORD` / `HOSTED=true` auth gate, path confinement, safe subprocesses, WebSocket auth)
> - Automated test suite (hardware profile matrix, API, E2E, export accuracy & audio sync, failure tests, real inference test, Docker persistence test)
> - Docker packaging (`video-studio:1.0.0`, default port `1993`, `PORT` env override, GPU/cgroup detection)
> - **Phase 0 Gate:** Write `docs/BACKEND_SPEC.md` and `docs/BACKEND_PLAN.md`, do **not** modify any frontend files or start Phase 1+ code, then stop and wait for user approval.
