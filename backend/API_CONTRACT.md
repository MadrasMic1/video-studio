# Video Studio — Frontend-to-Backend API Contract

Generated directly from the existing React/TypeScript frontend (`src/types/studio.ts`, `src/App.tsx`, `src/components/ControlSidebar.tsx`, `src/components/PreviewCanvas.tsx`, `src/components/pro/*`, `src/components/editor/EditorWorkspace.tsx`, `src/components/export/ExportWorkspace.tsx`).

---

## 1. Frontend Surface Mapping

| Section | UI Controls & State Shapes | Modals / Actions |
| --- | --- | --- |
| **Basic** | `mode` (`image`/`video`), `model`, `uploadedAsset` (`jpg`/`jpeg`/`png`/`mp3`/`wav`), `prompt` + sample tags, `aspectRatio` (`auto`/`16:9`/`9:16`/`1:1`/`21:9`), `duration` (`4`/`8`/`12`/`16`), `quality` (Video: `480p`/`720p`/`1080p`; Image: `1080p`/`2K`/`4K`), `format` (`MP4`/`PNG`/`WEBM`) | Generate, Upscale (`1080p` video / `4K` image), Download, Export JSON, History Drawer (restore/delete/clear) |
| **Pro** | `composerMode` (`image`/`video`), `prompt` (`@tag` + `#movement`), `videoModel`, `imageModel`, `videoResolution` (`480p`/`720p`/`1080p`), `imageResolution` (`1K`/`2K`/`4K`), `aspectRatio` (`16:9`/`21:9`/`9:16`/`1:1`), `duration` (`5s`/`10s`), `audioOn`, `batchCount` (`1..4`), `projects`, `generations` (favorite/delete), `elements` (like/create/upload) | `Elements & References` (tabs: `uploads`/`presets`/`elements`/`generations`/`liked`, categories: `all`/`characters`/`locations`/`props`, Character Sheet Builder w/ image upload + `model` + `prompt`), `Film setup` (`genre`, `era`, `tempo`), `Camera` (`camera`, `lens`, `aperture`, ordered `movements[]` — 33 moves), `Color palette` (20 presets + custom builder w/ hex swatches & image sampling), `Lighting` (6 presets + custom 3D multi-light rig up to 4 lights) |
| **Editor** | `mediaBin[]`, `timeline[]` of `EditorClip` (`id`, `source`, `title`, `src`, `aspectRatio`, `baseDuration`, `trimStart`, `trimEnd`, `speed` `0.25..2`, `volume` `0..100`, `brightness` `50..150`, `contrast` `50..150`, `saturation` `0..200`, `filter` `normal`/`matte`/`noir`/`warm`/`cool`, `overlayText`, `overlayPosition` `top`/`center`/`bottom`, `overlaySize` `14..48`, `transition` `none`/`fade`/`dissolve`/`wipe`) | Upload clip, Add to timeline, Split/Slice, Cut, Duplicate, Merge Next, Reorder, Trim In/Out, Speed/Slow-Mo, Text Overlay, Adjust/Filter, Transition, Undo |
| **Export** | `platform` (`custom`/`youtube`/`instagram`/`tiktok`), `aspectRatio` (`16:9`/`9:16`/`4:5`/`1:1`/`21:9`), `format` (`MP4 (H.264)`/`MP4 (H.265)`/`WEBM (VP9)`/`MOV (ProRes)`), `resolution` (`480p`/`720p`/`1080p`/`2K`/`4K`), `bitrateMbps` (`2..60`), `fileName`, `exportLocation`, `showOverlay`, `username`, `description` | Live Social Overlay Preview (safe zones, Reels, TikTok, YouTube Shorts/Landscape), File Size Estimate, Render & Stream Download |

---

## 2. REST API Endpoints

### System & Hardware
- `GET /api/system/health` → `{ status, version, ffmpeg_available, cuda_available, queue_depth, active_job_id }`
- `GET /api/system/hardware-and-models` →
  ```json
  {
    "hardware": {
      "cpu_model": "string",
      "physical_cores": 6,
      "logical_threads": 12,
      "ram_total_gb": 32.0,
      "ram_available_gb": 22.4,
      "gpu_name": "string | null",
      "cuda_version": "string | null",
      "vram_total_gb": 8.0,
      "vram_available_gb": 7.2,
      "disk_free_gb": 180.5,
      "tier": "tier_1 | tier_2 | tier_3 | cpu_only",
      "ffmpeg_available": true
    },
    "models": [
      {
        "id": "wan-2.1-t2v-1.3b",
        "name": "Wan 2.1 T2V-1.3B",
        "type": "video",
        "min_vram_gb": 6,
        "min_ram_gb": 16,
        "disk_size_gb": 5.8,
        "compatible": true,
        "recommended": true,
        "disabled_reason": null,
        "installed": false,
        "download_progress": 0
      }
    ]
  }
  ```

### First-Run Setup & Model Downloader (`/api/setup/*`)
- `GET /api/setup/status` → Directories, installed dependencies, FFmpeg status, installed models
- `GET /api/setup/dependencies` → Detailed status of `python`, `torch`, `cuda`, `diffusers`, `transformers`, `accelerate`, `huggingface_hub`, `ffmpeg`, `pynvml`, `psutil`
- `POST /api/setup/download` → Body `{ "model_ids": ["wan-2.1-t2v-1.3b"] }` → Returns `{ "job_id": "..." }`
- `GET /api/setup/models/{model_id}` → Single model compatibility + local checkpoint status
- `DELETE /api/setup/models/{model_id}` → Remove downloaded checkpoint files

### Basic Studio (`/api/basic/*`)
- `POST /api/basic/upload` → Multipart `file` (`jpg`/`jpeg`/`png`/`mp3`/`wav`) → `{ asset_id, name, size, mimeType, kind, url }`
- `POST /api/basic/generate` → Body: `{ mode, model, prompt, aspectRatio, duration, quality, format, uploadedAssetId? }` → `{ job_id, status: "queued" }`
- `POST /api/basic/upscale` → Body: `{ sourceId, targetQuality, mode }` → `{ job_id, status: "queued" }`
- `GET /api/basic/history` → List of `IterationRecord`-compatible objects
- `DELETE /api/basic/history/{record_id}` / `DELETE /api/basic/history`
- `GET /api/basic/download/{job_id}` → Streams generated file

### Pro Cinema Studio (`/api/pro/*`)
- `POST /api/pro/compile` → Compiles structured `{ mode, prompt, model, aspectRatio, resolution, duration, audioOn, filmSetup, camera, colorPalette, lighting, activeElements[] }` → `{ compiled_prompt, inference_config }`
- `POST /api/pro/generate` → Queues Pro Video/Image generation (supports `batchCount` `1..4`) → `{ job_id, compiled_prompt, status: "queued" }`
- `GET /api/pro/generations` / `PATCH /api/pro/generations/{id}/favorite` / `DELETE /api/pro/generations/{id}`
- `GET /api/pro/elements` / `POST /api/pro/elements` / `PUT /api/pro/elements/{id}` / `DELETE /api/pro/elements/{id}` / `PATCH /api/pro/elements/{id}/like`
- `POST /api/pro/elements/upload` → Multipart image upload stored in `./storage/uploads/`
- `POST /api/pro/elements/character-sheet` → Body `{ name, model, prompt, category, referenceUploadId? }` → `{ job_id, element }`
- `GET /api/pro/palettes` / `POST /api/pro/palettes`
- `GET /api/pro/lighting` / `POST /api/pro/lighting`
- `GET /api/pro/projects` / `POST /api/pro/projects`

### Editor (`/api/editor/*`)
- `POST /api/editor/upload` → Multipart media upload → `EditorClip` JSON
- `POST /api/editor/trim` → Body `{ clip, trimStart, trimEnd }` → `{ job_id, output_url }`
- `POST /api/editor/split` → Body `{ clip, splitTime }` → `{ part_a, part_b }`
- `POST /api/editor/merge` → Body `{ clipA, clipB, transition }` → `{ job_id, output_url }`
- `POST /api/editor/render-clip` → Applies speed/slow-mo, volume, brightness/contrast/saturation, filter preset, text overlay, transition via FFmpeg → `{ job_id }`
- `POST /api/editor/timeline` → Validates & persists full `EditorClip[]` sequence; `GET /api/editor/timeline` loads it

### Export (`/api/export/*`)
- `POST /api/export/estimate` → Body `{ durationSeconds, bitrateMbps, resolution, format }` → `{ estimated_size_mb, recommended_bitrate_mbps }`
- `POST /api/export/render` → Body `{ timeline: EditorClip[], platform, aspectRatio, format, resolution, bitrateMbps, fileName, overlay }` → `{ job_id, status: "queued" }`
- `GET /api/export/stream/{job_id}` → Streams final rendered file with `Content-Disposition: attachment`

---

## 3. WebSocket Events (`WS /ws/jobs/{job_id}`)

```json
{
  "job_id": "uuid",
  "kind": "generation | upscale | download | editor | export | character_sheet",
  "status": "queued | running | completed | failed | cancelled",
  "progress": 0,
  "stage": "Compiling cinema prompt",
  "queue_position": 0,
  "preview_url": "/storage/outputs/preview.jpg",
  "result": {},
  "error": null,
  "timestamp": "2026-12-30T21:55:00Z"
}
```
