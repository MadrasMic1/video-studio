# Video Studio — Phase 0 Backend Audit & Implementation Plan

> **Phase 0 Status:** Complete — awaiting your approval before starting Phase 1.  
> **Frontend Modification Check:** Zero files under `src/`, `index.html`, or `vite.config.ts` were modified.  
> **Related Spec:** `docs/BACKEND_SPEC.md`

---

## 1. Executive Summary & Critical Blockers

The existing Python backend under `/backend/` provides a working FastAPI skeleton with safe path confinement, real hardware probing (basic NVIDIA/CPU/RAM/disk), an in-memory single-GPU FIFO queue, WebSocket broadcasting, JSON file persistence, and basic FFmpeg clipping. However, **it cannot yet run end-to-end as a real production studio** due to four critical blockers:

1. **Simulated / Broken Inference & Upscaling:**
   - `backend/inference_engine.py` silently falls back to generating a JPEG preview card (`"simulated": True`) whenever weights/torch are missing—violating the *"never return fake output"* rule—**and crashes with `TypeError`** on line 281 (`out_path=` vs. parameter `output_path=`).
   - `backend/routers/basic.py` `/api/basic/upscale` ignores `sourceUrl` completely and invokes `run_generation` with `"Upscaled master"`.
   - `DiffusersBackend.generate()` ignores `reference_paths` and `audio_on`, and blindly calls `DiffusionPipeline.from_pretrained()` for all model types.
2. **Export ↔ CutStudio Timeline Disconnect (Needs Approval Decision):**
   - `src/components/editor/EditorWorkspace.tsx` mounts `<CutStudioApp studioMediaBin={mediaBin} onNotify={onNotify} />` and **ignores** `timeline`, `onTimelineChange`, `onAddMediaClip`, and `onSendToExport`.
   - `src/App.tsx` passes the **legacy** `editorTimeline: EditorClip[]` (from `localStorage`) to `<ExportWorkspace timeline={editorTimeline} />`.
   - **Impact:** Any multi-track edits made inside CutStudio (V2/V1/A1/A2, transforms, crops, blend modes, transitions, titles, speed, fade, mixer) never reach Export. Under the strict *"do not change anything on frontend"* rule, the backend can support **both** schemas (`/api/export/render` for legacy `EditorClip[]` and a new `/api/export/cutstudio-render` endpoint for CutStudio's integer-frame project JSON), **but wiring Export UI to read CutStudio's timeline requires explicit permission to touch the frontend**.
3. **Frontend API Client ↔ Backend Schema & Port Mismatch:**
   - `src/services/studioApi.ts` defaults to `http://127.0.0.1:8000` and sends **`snake_case`** fields (`aspect_ratio`, `duration_seconds`, `bitrate_mbps`, `file_name`, `clips`, `input_file`, `trim_start`, `trim_end`, `{ timeline }`), while `backend/routers/*.py` expects **`camelCase`** (`aspectRatio`, `durationSeconds`, `bitrateMbps`, `fileName`, `timeline: list[...]`, `clip`, `trimStart`, `trimEnd`).
   - Default port across `backend/main.py`, `install.py`, `.env.example`, and `studioApi.ts` is `8000` / `3000` / `5173`, **not `1993`**.
4. **Inaccurate, Gated, or Non-Official Entries in `backend/model_registry.json`:**
   - Several Hugging Face repo IDs, file names, disk sizes, VRAM minimums, and licenses do not match the real upstream repositories (see Section 5 — Model Verification Table). Notably:
     - `tencent/HunyuanVideo-1.5` is ~372 GB native multi-variant repo under a non-standard license excluding **EU, UK, South Korea**.
     - `MiniMaxAI/MiniMax-H3-GGUF`, `-INT8`, `-33B` are not the official repo names (`MiniMaxAI/MiniMax-H3` is the official repo, with a community license excluding **US, EU, UK, South Korea** and capping revenue at $20M).
     - `Lightricks/LTX-2.5-22B` is actually `Lightricks/LTX-2.5` and is **gated** (requires HF account + token).
     - `black-forest-labs/FLUX.1-dev` is **gated** (HF token + non-commercial license) and ~23–24 GB BF16, not 12.1 GB FP8.
     - `stabilityai/stable-diffusion-xl-base-1.0` is mislabeled as `SDXL Lightning (FP16)`.
     - `city96/FLUX.1-schnell-gguf` does not contain `flux1-schnell-Q4_K_M.gguf` (it has `Q4_K_S` / `Q4_0`, and GGUF DiT alone lacks CLIP-L/T5-XXL/VAE).

---

## 2. File-by-File Backend & Installer Audit

| File | Status | What Actually Works | Gaps / Bugs Found |
| --- | --- | --- | --- |
| `backend/main.py` | **Partial** | FastAPI lifespan, CORS, router mounting, confined `/storage/uploads` & `/storage/outputs` routes, `WS /ws/jobs/{job_id}` | Docstring port `8000`; CORS defaults to `3000`/`5173`; does **not** serve built frontend (`dist/`) at `/`; no `APP_PASSWORD` / `HOSTED` auth on HTTP, media, or WS; no security headers or rate limiting |
| `backend/config.py` | **Real** | `resolve_confined_path()`, `sanitize_filename()`, `make_unique_filename()`, extension allowlists, directory init, `MAX_UPLOAD_BYTES` (250 MB) | Needs `PORT` (default `1993`), `HOST`, `DIST_DIR`, `DB_PATH` (SQLite), `PROXIES_DIR`, `TEMP_DIR`, `APP_PASSWORD`, `HOSTED` flags; verify `resolve_confined_path` rejects symlinks escaping base dir |
| `backend/state_store.py` | **Real (Wrong Backend)** | Thread-safe atomic JSON read/write to `./storage/state/*.json` | Spec requires **SQLite** database with schema migrations, transactions, and one-time import helper (not flat JSON files) |
| `backend/job_queue.py` | **Partial** | Single-worker FIFO `asyncio.Queue`, `release_gpu_memory()`, WebSocket broadcast, OOM error message rewrite | **In-memory only** (`self._jobs` lost on restart); no SQLite persistence; no restart recovery for interrupted jobs; no cancel endpoint or cancellation token; no retry; queue positions of waiting jobs aren't updated as jobs finish |
| `backend/hardware_profiler.py` | **Partial** | Detects CPU (`platform`/`/proc/cpuinfo`), RAM (`psutil`), NVIDIA GPU/VRAM/CUDA (`pynvml` → `torch.cuda`), free disk (`shutil.disk_usage`), FFmpeg presence | Does **not** detect Docker cgroup CPU/RAM limits; no non-NVIDIA GPU detection (AMD/Intel/Apple MPS) warning; no NVIDIA driver version check/link; **recommends `wan-2.1-t2v-1.3b` & `sdxl-lightning-fp16` on `cpu_only`**; `is_model_installed()` accepts any single `.json` > 1 KB; no checksum/manifest verification, no license/gated fields, no model capability metadata |
| `backend/model_registry.json` | **Partial (Inaccurate)** | 12 structured entries (9 video, 3 image) with tier/VRAM/RAM/disk metadata | Multiple wrong repo IDs, wrong `required_files`, understated disk/VRAM sizes, missing `license`, `gated`, `capabilities` (fps/durations/ratios/refs), and `sha256`/manifest fields (see Section 5) |
| `backend/downloader.py` | **Partial** | Uses `huggingface_hub`, confined target dir, model delete | **Fake linear progress** (`pct += 3.5` every 0.8s instead of real byte progress); `Path(fname).name` strips nested repo subdirectories; no cancel/pause; no SHA256 or completion manifest; no pre-flight disk-space check; no gated-token error guidance; no resume-safe state in SQLite |
| `backend/inference_engine.py` | **Stub / Broken** | Latent-safe 16px dimension math (`compute_dimensions`), registry lookup | **Silently simulates JPEG card** on missing weights/deps; **bug on line 281** (`out_path=` kwarg mismatch → `TypeError`); `DiffusersBackend` ignores `reference_paths` & `audio_on`; uses generic `DiffusionPipeline` instead of model-specific adapters (Wan/Hunyuan/LTX/SDXL/Flux); **no GGUF backend**; **no ComfyUI headless backend** (`_comfyui_url` read and never used); no step-level progress or cancellation check; no output probing/metadata |
| `backend/ffmpeg_service.py` | **Partial** | Safe `subprocess.run(..., shell=False)` arg lists, `FILTER_MAP`, `FORMAT_CODECS`, `atempo` chaining, `drawtext` escaping | Double-encodes every clip during concat; **fails/breaks mixing silent images (`-an`) with audio videos** or videos without an audio stream; ignores `dissolve` and `wipe` transitions (only fade-in); no CutStudio multi-track compositor; no real FFmpeg progress parsing (`-progress pipe:1`); no `ffprobe` metadata extraction; no proxy generation; no hardware encoder auto-detect (`h264_nvenc` fallback to `libx264`); `drawtext` lacks explicit font path handling (can fail in minimal Linux/Docker images) |
| `backend/routers/system.py` | **Real** | `/health`, `/hardware-and-models`, `/jobs/{job_id}` | Needs `/jobs` list, `/jobs/{job_id}/cancel`, `/jobs/{job_id}/retry`, disk/RAM/VRAM live metrics, auth status endpoint, and non-200 HTTP `404` when job not found (currently returns `200 {"status": "not_found"}`) |
| `backend/routers/setup.py` | **Partial** | `/dependencies`, `/status`, `/models/{id}`, `/download`, `DELETE /models/{id}` | Missing driver check & official links, HF token validation/gated check, real byte progress, cancel download, verify installed integrity, disk-space preflight error, automatic recommended model selection endpoint, and setup-complete state |
| `backend/routers/basic.py` | **Partial / Stub** | `/upload` (confined + size/ext check), `/generate` (enqueues job), `/history` CRUD, `/download/{job_id}` | `/upscale` is **fake** (calls `run_generation` ignoring `sourceUrl`!); no model compatibility check before enqueueing `/generate`; `uploadedAssetName` lookup only checks basename and silently drops missing files; no audio reference handling; ignores `format` conversion (`MP4`/`WEBM`/`PNG`); no `ffprobe` output metadata |
| `backend/routers/pro.py` | **Partial** | Prompt compiler (`compile_cinema_prompt`), `/generate`, CRUD for elements/palettes/lighting/projects/generations, element upload, character sheet endpoint | `batchCount` (`1..4`) is **ignored** (always generates 1 output!); `activeElements` reference thumbnails are **never passed** as `reference_paths` to inference; `colorPalette`/`lighting` metadata isn't applied to post-process or reference conditioning; character sheet doesn't guarantee compatible image model check; no SQLite persistence; no media cleanup on delete |
| `backend/routers/editor.py` | **Partial** | `/upload`, `/timeline` GET/POST, `/split`, `/trim`, `/merge`, `/render-clip` | `/upload` **hardcodes** `baseDuration: 8.0, trimEnd: 8.0, aspectRatio: "16:9"` without `ffprobe`; **models legacy `EditorClip[]` only** — no CutStudio project/track/bin/marker/transition/mixer persistence; no proxy generation endpoint; no waveform/thumbnail extraction endpoint; `/merge` hardcodes `1080p` and `16 Mbps` |
| `backend/routers/export.py` | **Partial** | `/estimate`, `/render`, `/stream/{job_id}` | **BUG on line 85:** returns `download_url: f"/api/export/stream/{safe_name}"` instead of `{job_id}`! Ignores `exportLocation`; no CutStudio multi-track export endpoint; `/render` accepts `2K`/`4K` while frontend caps video export at `1080p`; no cancel/cleanup of partial outputs |
| `backend/requirements.txt` | **Partial** | Lists core FastAPI/psutil/pynvml/Pillow/hf_hub deps | **Uses `>=` unpinned ranges** (spec requires **pinned versions**); ML stack is commented out; missing `aiosqlite` (or stdlib `sqlite3` wrapper), `httpx`, `pytest`, `numpy`, `scipy`, `diffusers` extras, `imageio`/`imageio-ffmpeg`, `gguf` / `llama-cpp` or ComfyUI integration pins |
| `install.py` | **Partial / Bug** | Creates `.venv`, detects CUDA via `nvidia-smi`, installs core + Torch + Diffusers, checks FFmpeg, runs hardware scan, downloads models | **BUG on line 280:** imports `load_registry` instead of `load_model_registry` (`ImportError` crash!); uses deprecated `resume_download=True`; launches docs mentioning **port `8000`**; does **not** install/build frontend (`npm ci && npm run build`); does **not** auto-install FFmpeg; does **not** detect missing/outdated GPU drivers with official links; does **not** start the app or open browser; unpinned `pip install` calls |
| `setup.bat` / `setup.sh` | **Partial** | Thin launchers invoking `install.py` | Do not verify/bootstrap Python 3.10+ cleanly or start the server; **missing** `start`, `stop`, `update`, and `uninstall` scripts for Windows & Linux/macOS |
| `.env.example` | **Partial** | Placeholders for `VITE_API_BASE_URL`, `ALLOWED_ORIGINS`, `HF_TOKEN`, `COMFYUI_URL`, storage dirs | Uses `VITE_API_BASE_URL="http://127.0.0.1:8000"` and `ALLOWED_ORIGINS` port `3000`; missing `PORT=1993`, `HOST`, `APP_PASSWORD`, `HOSTED`, `STUDIO_DB_PATH` |

---

## 3. Documentation vs. Code Disagreements (Code Trusted)

| Topic | `PROJECT_DOCUMENTATION.md` | `backend/API_CONTRACT.md` | Actual Frontend Code | Actual Backend Code |
| --- | --- | --- | --- | --- |
| **Active Editor Model** | CutStudio Zustand integer-frame store (`src/cutstudio/store.ts`, 24 fps, multi-track V2/V1/A1/A2, effects, transitions, titles, mixer) | Legacy flat `EditorClip[]` (`filter: normal/matte/noir/warm/cool`, single `overlayText`) | **Split:** CutStudio runs in Editor tab; **legacy `editorTimeline: EditorClip[]`** is still what `App.tsx` passes to `ExportWorkspace`! | Legacy `EditorClipModel[]` only (`backend/routers/editor.py`) |
| **Export Video Resolution Cap** | Strictly `480p`, `720p`, `1080p` | Lists `480p`, `720p`, `1080p`, `2K`, `4K` | `VIDEO_EXPORT_RESOLUTIONS = ['480p', '720p', '1080p']` | Allows `480p`, `720p`, `1080p`, `2K`, `4K` |
| **API Field Naming & Port** | Mentions FastAPI local backend, no port mismatch callout | Shows `camelCase` bodies, `/ws/jobs/{job_id}` | `studioApi.ts` defaults to `http://127.0.0.1:8000`, sends **`snake_case`**, expects `filename`, `estimated_mb`, `queued` | Defaults to `8000` (docstrings/install), expects **`camelCase`**, returns `asset_id`, `estimated_size_mb`, `model_ids` |
| **Frontend Integration State** | Notes browser preview is simulated; backend is optional | Describes REST/WS contract as connected | `App.tsx` and `ProStudioWorkspace.tsx` run **simulated `setInterval` progress** using `CURATED_VISUALS`; only `useHardwareModels.ts` calls the backend (with Tier 1 offline fallback) | Routers exist independently; never called by generation/editor/export UI yet |
| **Model Lists in UI vs. Registry** | Lists the 12 `model_registry.json` entries | References `wan-2.1-t2v-1.3b` | `src/data/presets.ts` has `Gen-3 Video / Stable Video`, `Wan 2.1`, `LTX-Video`; `src/data/cinemaPresets.ts` has 17 static video names (`CogVideoX`, `Mochi`, `Open-Sora`, etc.) & 3 image names (`Soul Cinema`, `Flux.1 Editorial`, `SDXL Cinema Still`), overridden when registry models are passed | Only 12 entries in `backend/model_registry.json` |
| **Basic / Pro Video Duration & Ratio** | Basic: `4/8/12/16s`, `auto/16:9/9:16/1:1/21:9`; Pro: `5s/10s`, `16:9/21:9/9:16/1:1` | Matches | Matches | `basic.py` matches `4/8/12/16`; `pro.py` accepts arbitrary string `duration`, defaults `5s` |
| **BottomPageBar in CutStudio** | Accurately notes removed | N/A | Removed from `CutStudioApp.tsx` | N/A |
| **Offline Fallback Hardware** | Mentions Tier 1 fallback | N/A | `useHardwareModels.ts` sets `tier: 1` (number) | `hardware_profiler.py` returns `tier: "tier_1" \| "tier_2" \| "tier_3" \| "cpu_only"` (string!) |
| **Upscale Action** | Upgrades output quality (`1080p` video / `4K` image) | `/api/basic/upscale` | Simulated flag toggle (`isUpscaled`) | Calls `run_generation()` ignoring `sourceUrl` |

---

## 4. Specification Requirements Gap Matrix

| Spec Section | Current State | Key Gaps to Close |
| --- | --- | --- |
| **Port `1993` & Single-Origin Serving** | Missing | Move all defaults from `8000`/`3000`/`5173` to `1993` (`PORT` env override); mount built `dist/` SPA fallback in FastAPI; keep API/WS/media on same origin; replace hardcoded `127.0.0.1:8000` in config/docs (note: `studioApi.ts` is frontend — document exact diff for later approval) |
| **1. Installer & Lifecycle Scripts** | Partial (broken import) | Fix `load_model_registry` import; pin all Python deps; install frontend deps & run `npm run build` in `install.py`; auto-install FFmpeg (winget/brew/apt or static binary fallback); driver missing/outdated diagnostics with official NVIDIA/AMD/Intel URLs; idempotent resume/repair; launch server + open browser on `http://localhost:1993`; add `start`, `stop`, `update`, `uninstall` scripts for `.sh` and `.bat` |
| **2. Hardware Detection & Auto-Models** | Partial | Add Docker cgroup v1/v2 CPU & RAM limits; detect non-NVIDIA GPUs (`rocm-smi`/DirectML/MPS/PCI) and report clear unsupported status; capture NVIDIA driver version; fix `cpu_only` rule (do not auto-recommend heavy video models that cannot practically run); verify real HF repos, sizes, licenses, gated flags, checksums; add safe disk headroom margin; add capability metadata (`resolutions`, `durations`, `aspect_ratios`, `fps`, `supports_i2v`, `supports_refs`, `supports_audio`) |
| **3. SQLite Persistence & Job Queue** | Missing / Partial | Replace JSON `state_store.py` & in-memory `job_queue.py` with SQLite (`WAL` mode) tables for `jobs`, `basic_history`, `pro_elements`, `pro_palettes`, `pro_lighting`, `pro_projects`, `pro_generations`, `editor_projects` (CutStudio + legacy), `assets`, `models`, `settings`; restart recovery marking interrupted `running` jobs as `failed`/`interrupted`; job cancel (SIGTERM subprocess / cooperative token), retry, live queue position broadcasts; one-time import endpoint for browser `localStorage` JSON snapshots |
| **4. Basic Section (Real)** | Partial / Fake | Remove silent JPEG simulation; real Diffusers image/video inference + real error messages when model missing/incompatible; **real FFmpeg/ESRGAN image & video upscaling** using `sourceUrl`; real format conversion (`MP4`/`WEBM`/`PNG`); real reference image/audio handling; save outputs + `ffprobe` metadata to SQLite & assets |
| **5. Pro Section (Real)** | Partial | Honor `batchCount` (`1..4`); pass resolved `activeElements` thumbnails into image/video conditioning (I2V / IP-Adapter / reference-conditioned pipeline where supported, with honest capability note where model is T2V-only); real character sheet generation using `referenceUploadName`; validate chosen model against hardware before enqueue; persist edits/favorites/deletes with orphaned-file cleanup |
| **6. Editor Section (Real)** | Partial | Run `ffprobe` on uploads (real duration, fps, resolution, audio channels, codec); persist CutStudio project schema (`tracks`, `clips`, `transitions`, `markers`, `flags`, `bins`, `mediaItems`) in SQLite; generate low-res edit proxies (`720p`/`540p` H.264 intra/fast) & audio waveforms + thumbnail strips; real server-side trim/split/merge/render endpoints matching CutStudio math |
| **7. Export Section (Real)** | Partial / Buggy | Fix `download_url` bug (`{job_id}`); build FFmpeg filtergraph compositor supporting **multi-track video layering**, crops, transforms, opacity, blend modes, CSS-equivalent filters, fades, `Cross Dissolve` / `Dip to Color` / `Wipe` transitions, **text/lower-third titles** (with bundled font path), solid generators, **mixed multi-track audio** (gain dB, pan, speed `atempo`, fades, cross-fades, silence padding when a clip lacks audio); single-pass encode (no double-encode); codecs `H.264`, `H.265`, `VP9`, `ProRes`; optional `h264_nvenc` with automatic `libx264` fallback; real `-progress pipe:1` WebSocket progress; cancellable FFmpeg subprocess |
| **8. Security** | Partial | Optional `APP_PASSWORD` / `HOSTED=true` session/cookie or Bearer auth middleware protecting **UI, `/api/*`, `/storage/*`, and `WS /ws/jobs/{job_id}`**; constant-time password compare (`hmac.compare_digest`); CSRF/Origin checks; reject symlinks escaping base dirs; strict upload MIME magic-byte sniffing (not extension alone); bundled font for `drawtext` + strict filter escaping; `no-store` / `nosniff` security headers |
| **9. Automated Testing** | Missing | Create `backend/tests/` covering mocked hardware matrix (`cpu_only`, `6/8/12/16/24/48 GB` VRAM), API contract tests, SQLite persistence & restart recovery, cancellation, path-traversal/auth security tests, FFmpeg render/export frame & audio-sync verification, E2E smoke tests, and optional GPU-gated real inference test |
| **10. Docker Packaging** | Missing | Multi-stage `Dockerfile` (Node build frontend → Python runtime with pinned deps + FFmpeg + font + non-root user), `docker-compose.yml` (CPU & NVIDIA GPU profiles), volumes for `/app/models` and `/app/storage`, `HEALTHCHECK` on `:1993/api/system/health`, tag `video-studio:1.0.0`, cgroup-aware hardware detection |

---

## 5. Verified Model Registry Table

Every entry in `backend/model_registry.json` was checked online against official Hugging Face repositories on **2027-01-02**.

| Registry ID | Current `hf_repo` in Code | Verified Online Status | Exact Official Repo | License | Gated / Token Required? | Real Disk Size (Approx.) | Registry Accuracy & Recommended Action |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `wan-2.1-t2v-1.3b` | `Wan-AI/Wan2.1-T2V-1.3B-Diffusers` | **Verified ✓** | `Wan-AI/Wan2.1-T2V-1.3B-Diffusers` | Apache 2.0 | **No** | ~1.3B DiT + T5/VAE (confirm exact repo bytes at setup; >5–16 GB w/ text encoder) | **Keep (Default Tier 1 video)**. Update size after inspecting HF file manifest; add `capabilities` (`480p`, T2V only, no audio). Do **not** auto-recommend on `cpu_only`. |
| `wan-2.2-ti2v-5b-offload` | `Wan-AI/Wan2.2-TI2V-5B-Diffusers` | **Verified ✓ (Size/VRAM Wrong)** | `Wan-AI/Wan2.2-TI2V-5B-Diffusers` | Apache 2.0 | **No** | **~34.2 GB** full repo (registry says `11.4 GB`!) | **Update metadata**: Native Diffusers repo is ~34 GB; recommend ~24 GB VRAM (or 12–16 GB w/ aggressive offload/FP8/quantization). Mark exact min VRAM conservatively so 8 GB cards don't OOM. |
| `wan-2.2-ti2v-5b-full` | `Wan-AI/Wan2.2-TI2V-5B-Diffusers` | **Verified ✓ (Size/VRAM Wrong)** | `Wan-AI/Wan2.2-TI2V-5B-Diffusers` | Apache 2.0 | **No** | **~34.2 GB** full repo (registry says `19.6 GB`) | **Update metadata**: Same repo as above; requires ~24 GB+ VRAM / 32–48 GB RAM for BF16 no-offload. |
| `hunyuan-video-1.5-8.3b` | `tencent/HunyuanVideo-1.5` | **Wrong Repo Packaging + Restricted License ⚠** | Native: `tencent/HunyuanVideo-1.5` (~372 GB!). Diffusers: `hunyuanvideo-community/HunyuanVideo-1.5-Diffusers-480p_t2v` / `720p_t2v` / `480p_i2v` | **Tencent Hunyuan Community License** (excludes **EU, UK, South Korea**; 100M MAU cap) | No (custom license acceptance/notice required) | **~30–35 GB** per Diffusers variant (raw repo is **~372 GB**!) | **Disable by default / switch to `optional`**. Point only to specific Diffusers variant repos (never `tencent/HunyuanVideo-1.5` snapshot!), correct disk size, and surface regional license restriction clearly in setup. |
| `minimax-h3-gguf-lowvram` | `MiniMaxAI/MiniMax-H3-GGUF` | **Wrong Repo ID + Restricted License ✗** | Official base: `MiniMaxAI/MiniMax-H3`. GGUF is **community-only** (e.g., `realrebelai/MiniMax-H3_GGUFs`, `Abiray/MiniMax-H3-GGUF`) | **MiniMax H3 Community License** (excludes **US, EU, UK, South Korea**; $20M revenue cap) | Check per community repo | 33B DiT + Qwen3-VL-32B encoder + stereo audio (far larger than `14.2 GB` end-to-end) | **Disable until explicitly opted in**. Do not invent/keep non-existent `MiniMaxAI/MiniMax-H3-GGUF`. Mark community GGUF & regional license restriction explicitly. |
| `minimax-h3-int8` | `MiniMaxAI/MiniMax-H3-INT8` | **Wrong Repo ID + Restricted License ✗** | Community-only (e.g., `deAPI-ai/minimax-h3-33b-int8`, `Comfy-Org/MiniMax-H3`) | **MiniMax H3 Community License** (excludes **US, EU, UK, South Korea**) | Check per repo | ~33B INT8 + encoder + VAE (much larger than `26.8 GB`) | **Disable by default**. Correct repo or keep disabled; requires ComfyUI headless backend + regional license warning. |
| `minimax-h3-full-bf16` | `MiniMaxAI/MiniMax-H3-33B` | **Wrong Repo ID + Restricted License ✗** | Official repo is **`MiniMaxAI/MiniMax-H3`** (not `-33B`) | **MiniMax H3 Community License** (excludes **US, EU, UK, South Korea**) | Check gated terms on official card | Full 33B DiT + Qwen3-VL-32B + stereo audio (>70–100+ GB VRAM/disk) | **Disable by default** unless user enables non-open-license models & has enterprise GPU (≥80 GB VRAM). |
| `ltx-2.5-22b` | `Lightricks/LTX-2.5-22B` | **Inexact Repo + Gated ⚠** | **`Lightricks/LTX-2.5`** | LTX-2.x Community License Agreement | **Yes (Gated — HF account + token required)** | Tens of GB (22B DiT + Gemma-derived encoder + VAE; >44 GB combined) | **Mark Optional (Requires HF Token)**. Never include in no-token auto-download. Legacy open alternative to evaluate: `Lightricks/LTX-Video` (2B/13B, 6–24 GB VRAM; check license/gated status on card before enabling). |
| `wan-2.2-a14b-full` | `Wan-AI/Wan2.2-A14B-Diffusers` | **Inexact Repo ID ⚠** | **`Wan-AI/Wan2.2-T2V-A14B-Diffusers`** (and `Wan-AI/Wan2.2-I2V-A14B-Diffusers`) | Apache 2.0 | **No** | **~50–60+ GB+** across MoE high/low-noise experts + encoder | **Update repo ID** to `Wan-AI/Wan2.2-T2V-A14B-Diffusers` (and optionally add separate I2V entry). Raise native VRAM target (enterprise/high-VRAM Tier 3; offload only with massive RAM). |
| `flux-1-schnell-gguf` | `city96/FLUX.1-schnell-gguf` (`flux1-schnell-Q4_K_M.gguf`) | **Repo Verified, File Name Missing ⚠** | `city96/FLUX.1-schnell-gguf` | Apache 2.0 | **No** | `Q4_K_S`: **6.78 GB**, `Q4_0`: **6.77 GB** (`Q4_K_M` 7.44 GB is in Unsloth repo) + CLIP-L / T5-XXL / VAE | **Fix `required_files`** to `flux1-schnell-Q4_K_S.gguf` (or switch to `Q4_0`), **and** declare companion encoder/VAE repos + combined disk/RAM size, **or** use a Diffusers FP8/NF4 pipeline adapter. |
| `flux-1-dev-fp8` | `black-forest-labs/FLUX.1-dev` | **Verified, Gated + Size/Format Wrong ⚠** | `black-forest-labs/FLUX.1-dev` | FluxDev Non-Commercial License | **Yes (Gated — HF account + token required)** | **~23–24 GB** raw BF16 (registry says `12.1 GB FP8`!) | **Mark Optional (Requires HF Token + Non-Commercial)**. Correct format (`bf16`) and disk/VRAM (~24 GB native, 12–16 GB w/ quantization). |
| `sdxl-lightning-fp16` | `stabilityai/stable-diffusion-xl-base-1.0` | **Mislabeled Model ⚠** | Base: `stabilityai/stable-diffusion-xl-base-1.0` · Lightning: `ByteDance/SDXL-Lightning` | CreativeML Open RAIL++-M (+ ByteDance terms for Lightning) | **No** | **~6.94 GB** main FP16 safetensors | **Fix labeling or repo**: Either rename base entry to `SDXL 1.0 Base (FP16)` or wire `ByteDance/SDXL-Lightning` 4-step/8-step checkpoint on top of SDXL Base. **Recommended default Tier 1 image model.** |

**Summary of Safe, No-Token, Permissive Default Candidates:**
- **Image (Default):** `SDXL 1.0 Base (FP16)` / `SDXL-Lightning` (Open RAIL++-M, ~6.94 GB, 6–8 GB VRAM), `FLUX.1 Schnell` (Apache 2.0, GGUF `Q4_K_S` or Diffusers w/ offload).
- **Video (Default):** `Wan 2.1 T2V-1.3B` (Apache 2.0, Tier 1, 480p), `Wan 2.2 TI2V-5B` (Apache 2.0, Tier 2/3 — check exact memory w/ offload), `Wan 2.2 T2V-A14B` (Apache 2.0, Tier 3), and optionally verify `Lightricks/LTX-Video` (2B/13B) as an extra low-VRAM option.
- **Disabled / Optional by Default:** `HunyuanVideo 1.5` (EU/UK/KR restricted), `MiniMax-H3` family (US/EU/UK/KR restricted + community quantized repos), `LTX-2.5` (gated token), `FLUX.1 Dev` (gated token + non-commercial).

---

## 6. Risks & Mitigations

| Risk | Severity | Mitigation |
| --- | --- | --- |
| **Export ↔ CutStudio disconnect** | **High** | Build backend to support **both** legacy `EditorClip[]` (`/api/export/render`) and full CutStudio project JSON (`/api/export/cutstudio-render`). Ask user before editing `src/` to connect ExportWorkspace to CutStudio store. |
| **GPU OOM during large video models or concurrent jobs** | **High** | Strict single-GPU FIFO queue, pre-flight free-VRAM check, conservative registry VRAM minimums (add safety margin), `enable_model_cpu_offload` / `vae_tiling`, guaranteed `del pipe` + `gc.collect()` + `torch.cuda.empty_cache()` in `finally`, clear OOM error messages suggesting smaller model/res. |
| **Non-NVIDIA GPUs (AMD/Intel/Apple) or CPU-only hosts** | **Medium** | Explicit hardware detection reporting GPU vendor, driver/CUDA status, and official driver links. Disable video AI generation on CPU-only with clear reason (while keeping Editor, Export, and FFmpeg 100% usable). Optional MPS/ROCm notes without silently crashing. |
| **FFmpeg `drawtext` / codec failures in minimal Linux/Docker** | **Medium** | Bundle DejaVu/Inter `.ttf` font inside repo/Docker image and pass explicit `:fontfile=` path; verify codecs at startup (`ffmpeg -encoders`); auto-fallback `h264_nvenc` → `libx264`; normalize every clip to identical sample rate (48 kHz stereo) & fps before concat/xfade to prevent audio drift or silent-clip crashes. |
| **Audio/Video drift & speed/transition mismatches vs. CutStudio** | **Medium** | Use integer frame math (`frame / fps`) matching `src/cutstudio/timecode.ts`, single-pass complex filtergraph (`xfade` + `acrossfade` + `amix`), `atempo` chaining, and automated export regression tests comparing duration, frame count, and audio sync offset (<1 frame). |
| **Partial/corrupt model downloads or HF rate-limits** | **Medium** | Stream real `huggingface_hub` download bytes (via custom `tqdm` subclass/hook) into SQLite + WS, pre-check disk space (`size * 1.25`), support cancel/resume, verify expected file sizes + SHA256 (when available) before writing `.installed.json` completion manifest. |
| **Security: exposed port `1993` (`HOSTED=true`)** | **High** | Require `APP_PASSWORD` when `HOSTED=true` (fail closed at startup if unset); protect **HTML, `/api/*`, `/storage/*`, and `WS /ws/jobs/{id}`** with `HttpOnly; SameSite=Lax` signed session cookie (or Bearer token); enforce symlink-safe path confinement, magic-byte upload checks, strict CSP/nosniff headers, and zero shell interpolation. |
| **Docker container reporting host RAM/CPU instead of limits** | **Medium** | Read Linux cgroup v2 (`/sys/fs/cgroup/memory.max`, `cpu.max`) and v1 fallbacks so hardware profiler respects container quotas accurately. |
| **Frontend `studioApi.ts` schema/port drift** | **High** | Keep canonical backend API clean and aligned to **port `1993` + relative URLs**. Provide a compatibility shim or explicitly request permission to update `src/services/studioApi.ts` / `useHardwareModels.ts` in the frontend wiring phase. |

---

## 7. Phased Implementation Plan & Tests

### Phase 1 — Config, Port `1993`, Single-Origin Server & Security Baseline
- **Scope:**
  - Update `backend/config.py` (default `PORT=1993`, `HOST`, `DIST_DIR`, `DB_PATH`, `PROXIES_DIR`, `TEMP_DIR`, `HOSTED`, `APP_PASSWORD`, symlink-safe confinement, magic-byte MIME validator).
  - Update `backend/main.py` (serve built `dist/` SPA fallback, security headers, relative-origin defaults, auth middleware supporting optional `APP_PASSWORD` / `HOSTED=true` across UI, `/api/*`, `/storage/*`, and `WS /ws/jobs/{job_id}`).
  - Update `.env.example` (port `1993`, relative URLs, `APP_PASSWORD`, `HOSTED`, `STUDIO_DB_PATH`).
  - Pin all versions in `backend/requirements.txt`.
- **Tests:**
  - Unit: `resolve_confined_path` blocks `..`, absolute paths, encoded traversal, and escaping symlinks.
  - Unit: MIME magic-byte check rejects disguised `.exe`/HTML uploaded as `.png`/`.mp4`.
  - API: `GET /` serves `dist/index.html` when built; `GET /api/system/health` returns `200`; `HOSTED=true` without `APP_PASSWORD` refuses startup; auth gate blocks unauthenticated `/api/*`, `/storage/*`, and `WS /ws/jobs/*` with `401`/`4401`, allows after login.

### Phase 2 — SQLite Persistence & Upgraded Job Queue
- **Scope:**
  - Implement `backend/database.py` (SQLite `WAL`, schema migrations) replacing JSON file persistence in `state_store.py` (keep compatible interface where useful).
  - Tables: `jobs`, `basic_history`, `pro_elements`, `pro_palettes`, `pro_lighting`, `pro_projects`, `pro_generations`, `editor_projects`, `assets`, `model_state`, `settings`.
  - Upgrade `backend/job_queue.py`: SQLite write-through, startup recovery marking interrupted `running` jobs as `failed` (`"Interrupted by server restart"`), cooperative cancellation tokens + subprocess PID termination, retry endpoint, accurate queue position updates, `GET /api/system/jobs`, `POST /api/system/jobs/{id}/cancel`, `POST /api/system/jobs/{id}/retry`.
  - Add one-time browser `localStorage` import endpoint (`POST /api/system/import-legacy-state`).
- **Tests:**
  - Unit/Integration: Persist jobs/state, simulate server restart, confirm completed jobs survive and interrupted `running` jobs recover cleanly.
  - Integration: Cancel a queued job (never runs) and a running job (terminates promptly, marks `cancelled`, releases lock/memory, next job runs).
  - Integration: Retry a failed job and confirm new run completes; verify WS delivers ordered events and live `queue_position`.

### Phase 3 — Hardware Profiler (Docker-Aware) & Verified Model Registry + Downloader
- **Scope:**
  - Upgrade `backend/hardware_profiler.py`: cgroup v1/v2 CPU/RAM limits, non-NVIDIA GPU detection (`rocm-smi`/DirectML/MPS notes), driver version check + official install links, strict `cpu_only` rules (disable heavy AI generation on CPU-only with clear explanation), disk headroom check, full model capability flags.
  - Rewrite `backend/model_registry.json` from Section 5 verified table (fix repo IDs, `required_files`, companion files, real sizes, licenses, gated flags, disable restricted/gated models by default, add `capabilities`).
  - Upgrade `backend/downloader.py`: real byte progress callbacks (replace fake linear timer), nested repo paths preserved, disk-space preflight, resume + cancel, file size / SHA256 verification, `.installed.json` manifest, clear gated/401/403 HF token error messages.
  - Update `backend/routers/setup.py`: driver diagnostics, HF token status/validation, cancel download, verify/repair model, auto-recommended model endpoint.
- **Tests:**
  - Unit matrix (mocked specs): verify exact `compatible`, `recommended`, and `disabled_reason` outputs for **`cpu_only`, `6 GB`, `8 GB`, `12 GB`, `16 GB`, `24 GB`, and `48 GB` VRAM** profiles + low-disk-space profile + Docker cgroup-limited RAM profile.
  - Unit: `is_model_installed()` rejects partial downloads / random `.json` files and accepts verified manifest.
  - Integration (mock HF server): download resumes after interruption, reports real byte progress, cancels cleanly, rejects insufficient disk, reports clear gated-token message on HTTP 401/403.

### Phase 4 — Real Inference Engine (No Fake Fallback)
- **Scope:**
  - Refactor `backend/inference_engine.py`:
    - Remove silent JPEG preview fallback and fix `_render_preview_card` kwarg bug. Raise structured, actionable errors when weights/deps/GPU are unavailable (only generate a labeled `"Demo"` preview if caller explicitly requests demo mode).
    - Implement real model-specific Diffusers adapters:
      - Image: `SDXL` / `SDXL-Lightning` (with img2img/reference conditioning when supported), `FLUX.1 Schnell` (with offload/quantization helper or GGUF companion pipeline).
      - Video: `Wan 2.1 T2V-1.3B`, `Wan 2.2 TI2V-5B` (T2V & I2V when image reference supplied), `Wan 2.2 T2V-A14B`.
      - Optional hooks: ComfyUI headless client (`COMFYUI_URL`) only for models flagged `engine: "comfyui-headless"`.
    - Step-level denoising progress callbacks (`callback_on_step_end`) honoring cancellation token.
    - Guaranteed GPU cleanup (`del pipe`, `gc.collect()`, `torch.cuda.empty_cache()`) after success, failure, or cancel.
- **Tests:**
  - Unit: Missing weights or incompatible GPU returns clear structured error (`compatible: false` / `not_installed`), **never** a fake image.
  - Unit: Cancel inside step callback stops inference cleanly and invokes GPU cleanup.
  - GPU-gated real smoke test (`@pytest.mark.gpu`): generates 1 real image (SDXL/Flux) and 1 short real video clip (Wan 2.1 1.3B), verifies output dimensions, non-blank pixels, duration, and VRAM freed after completion.

### Phase 5 — Real Basic & Pro Processing Pipelines
- **Scope:**
  - `backend/routers/basic.py`: Validate model compatibility before enqueue; pass real reference image path & optional audio track; support output format conversion (`MP4`/`WEBM`/`PNG`); **replace fake `/upscale`** with real FFmpeg Lanczos/unsharp (or Real-ESRGAN if installed) image & video upscaling reading actual `sourceUrl`; probe output with `ffprobe` and persist to SQLite.
  - `backend/routers/pro.py`: Honor `batchCount` (`1..4`) returning all generated items; resolve `activeElements` thumbnails into `reference_paths` (passing to I2V / img2img where model supports it and recording which refs were used vs. prompt-only); real character sheet builder using `referenceUploadName`; validate model compatibility; SQLite CRUD + clean up orphaned media files on delete.
- **Tests:**
  - Integration: Basic upload → validate → upscale real image (`1080p` → `4K`) and real video (`480p` → `1080p`) via FFmpeg, verify output resolution actually matches target using `ffprobe`.
  - Integration: Basic rejects incompatible model (`400`) and missing `sourceUrl` (`404`).
  - Integration: Pro compile matches frontend prompt rules; `batchCount=3` queues/returns 3 distinct outputs; deleting generation cleans DB row and unreferenced output file.

### Phase 6 — Editor Persistence, Media Probing & Proxy Generation
- **Scope:**
  - Upgrade `backend/routers/editor.py`:
    - Run `ffprobe` on every upload to record real `duration`, `width`, `height`, `fps`, `codec`, `audioChannels`, `sampleRate`, `aspectRatio`.
    - Add proxy generation job (`540p`/`720p` fast-seek H.264), thumbnail strip generation, and waveform peaks JSON endpoint.
    - Add CutStudio project persistence endpoints (`GET/PUT /api/editor/project`, `GET/POST/DELETE /api/editor/projects`) storing integer-frame `tracks`, `clips`, `transitions`, `markers`, `flags`, `bins`, `mediaItems` in SQLite alongside legacy `/api/editor/timeline`.
    - Update `/trim`, `/split`, `/merge`, `/render-clip` to handle silent clips, real aspect ratios, and cancelable FFmpeg subprocesses with progress parsing.
- **Tests:**
  - Integration: Upload real MP4 (with audio), silent MP4, MP3, WAV, and PNG → verify accurate `ffprobe` metadata.
  - Integration: Generate proxy, thumbnail strip, and waveform JSON; verify files exist and are confined to storage.
  - Integration: Save/reload full CutStudio multi-track project JSON across server restart; verify trim/split/merge outputs with `ffprobe`.

### Phase 7 — Real FFmpeg Compositor & Export Engine
- **Scope:**
  - Fix `backend/routers/export.py` (`download_url` uses `{job_id}`); cap video export appropriately or validate per format; add `/api/export/cutstudio-render` (multi-track CutStudio JSON) alongside legacy `/api/export/render`.
  - Upgrade `backend/ffmpeg_service.py`:
    - Single-pass FFmpeg `filter_complex` compositor (eliminates double-encode).
    - Bundle open-licensed `.ttf` font and pass explicit `:fontfile=` for `drawtext` titles / lower-thirds.
    - Video pipeline: multi-track stacking (`V1`→`Vn`), transforms/scale/rotate/crop/flip, opacity & blend modes, CSS-equivalent color adjustments & filter presets, fade in/out, `Cross Dissolve` / `Dip to Color` / `Wipe` (`xfade`), solid color generators.
    - Audio pipeline: normalize to 48 kHz stereo; synthesize silence (`anullsrc`) for image/silent clips; per-clip speed (`atempo` chain), dB volume, stereo pan, fade in/out, `acrossfade`, per-track mute/solo, master bus `amix` + limiter.
    - Codecs: `MP4 (H.264)`, `MP4 (H.265)`, `WEBM (VP9)`, `MOV (ProRes)` + `PNG` frame export; auto-detect `h264_nvenc` with clean `libx264` fallback.
    - Real `-progress pipe:1` parsing into WebSocket progress % + kill subprocess on job cancel + remove partial temp files.
- **Tests:**
  - Accuracy test: Render multi-track sequence (image + video + silent video + title + Cross Dissolve + Dip to Color + Wipe + audio track w/ fade & speed) in `H.264`, `H.265`, `VP9`, and `ProRes`; verify container, codec, exact dimensions, duration (±1 frame), and audio stream presence (`48 kHz` stereo) via `ffprobe`.
  - Visual comparison test: Extract mid-clip/mid-transition/title frames via FFmpeg and confirm non-blank frames, expected color shift (noir B&W saturation ≈ 0, brightness delta), and title pixels rendered.
  - Audio sync test: Synthetic click-track video + audio at `1.0x`, `0.5x`, `2.0x` speed → measure peak offset < 1 frame (41.7 ms at 24 fps).
  - Failure/cancel test: Cancel mid-export → subprocess terminated, no orphan temp files, job marked `cancelled`.

### Phase 8 — One-Command Installer & Lifecycle Scripts
- **Scope:**
  - Fix `install.py` (`load_model_registry` bug, drop deprecated `resume_download`, port `1993`, pinned deps, idempotent resume/repair, install Node deps & `npm run build`, detect/install FFmpeg, check GPU driver & print official driver URLs, start backend & open `http://localhost:1993`).
  - Update `setup.bat` and `setup.sh`; add `start.bat`/`start.sh`, `stop.bat`/`stop.sh`, `update.bat`/`update.sh`, `uninstall.bat`/`uninstall.sh`.
- **Tests:**
  - Dry-run / idempotency test: Re-running `install.py --skip-models` twice does not recreate `.venv` or re-download already installed packages/assets.
  - Verify `start` → `http://localhost:1993/api/system/health` responds → `stop` shuts down cleanly leaving no orphan processes.
  - Verify driver-missing warning outputs clear explanation + official vendor link without attempting silent driver install.

### Phase 9 — Docker Packaging (`video-studio:1.0.0`) & Final Acceptance
- **Scope:**
  - Multi-stage `Dockerfile`: Node stage builds `dist/`; Python slim/CUDA runtime installs pinned deps, FFmpeg, bundled fonts, non-root user; `EXPOSE 1993`; `ENV PORT=1993`; `HEALTHCHECK` calling `http://127.0.0.1:${PORT}/api/system/health`.
  - `docker-compose.yml` with CPU profile, NVIDIA GPU (`deploy.resources.reservations.devices`) profile, named/bind volumes for `/app/models` and `/app/storage`.
  - Build & tag `video-studio:1.0.0`.
- **Tests:**
  - Docker build test: Image builds cleanly and stays lean (no build caches/node_modules inside final image).
  - Docker persistence test: Run container on custom `PORT=2993` with mounted volumes, create SQLite history/project + upload asset, recreate container, verify data & files persist identically.
  - Docker cgroup limit test: Run with `--memory=4g --cpus=2`, verify `/api/system/hardware-and-models` reports container limits (~4 GB RAM, 2 CPUs), not host totals.
  - Main acceptance test: Full workflow in fresh environment — health → hardware/models → upload → edit/save → export MP4/WEBM/ProRes → download stream (`200`, valid media) → restart → records survive.

---

## 8. Decisions Requested Before Starting Phase 1

Please confirm how you want to proceed on these three items before I touch any code:

1. **Approval of Phase 1–9 Plan:** Proceed sequentially starting with Phase 1 (Config, Port `1993`, Security Baseline)?
2. **Export ↔ CutStudio Disconnect (Frontend Rule):** Keep **zero** frontend changes for now (adding backend `/api/export/cutstudio-render` alongside legacy `/api/export/render`), **or** allow a minimal later frontend phase to wire `studioApi.ts`, relative URLs/port `1993`, the setup/login/error/cancel UI states, and CutStudio→Export handoff?
3. **API Compatibility & Optional Models:** Confirm keeping `HunyuanVideo 1.5`, `MiniMax-H3`, `LTX-2.5`, and `FLUX.1 Dev` **disabled/optional by default** (due to regional licenses or gated tokens), and using verified Apache/OpenRAIL models (`Wan 2.1 1.3B`, `Wan 2.2 TI2V-5B`, `SDXL / SDXL-Lightning`, `FLUX.1 Schnell`) as the default registry.
