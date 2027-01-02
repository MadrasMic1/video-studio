# Video Studio — Complete Project Documentation

This document explains everything currently built in **Video Studio**, organized by its four main workspace sections (**Basic**, **Pro**, **Editor**, and **Export**), along with the shared **Hardware Profiler & Model Registry** and the **Local Python Backend**.

---

## 1. Overview & Application Architecture

**Video Studio** is a React + TypeScript + Tailwind CSS web application designed for AI-assisted image/video generation, multi-track browser-based video editing, and platform-aware social export previews.

### Tech Stack
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Lucide icons (`lucide-react`)
- **Editor State Management:** Zustand (`src/cutstudio/store.ts`)
- **Browser Media & Audio:** HTML5 `<canvas>` compositor, Web Audio API (`AudioContext`), object URLs (`URL.createObjectURL`)
- **Persistence:** `localStorage` for Basic history, Pro studio data (elements, palettes, lighting presets, generations, projects), and AI Video Studio clip handoff (`mediaBin` / `timeline`)
- **Optional Local Backend:** Python (FastAPI + Uvicorn + WebSockets), FFmpeg, Diffusers / GGUF / ComfyUI headless architecture, hardware detection (`psutil`, `torch`, `pynvml`)

### Global Navigation & Cross-Section Flow
- **Top Navigation Bar (`src/components/TopNav.tsx`):**
  - Left: **Video Studio** logo & title (clicking returns to the Pro tab)
  - Center: Segmented tab switcher for **Basic**, **Pro**, **Editor** (shows clip count badge when clips exist), and **Export**
  - Right: **GPU Ready** indicator whose tooltip shows the active GPU, VRAM, RAM, hardware tier, and whether the local Python backend is online or running in reference offline mode
- **Default Landing Tab:** `Pro` (Cinema Studio)
- **End-to-End Pipeline:**
  1. Generate video clips in **Basic** or **Pro** → automatically pushed into the studio media bin and sequence (`App.tsx` → `handleVideoClipCreated`).
  2. Edit sequences in **Editor** (**CutStudio**) using imported local files, demo generated assets, or clips pulled from Basic/Pro.
  3. Preview framing, social overlays, format, bitrate, and export metadata in **Export**.

### Key Directory Layout
```text
/
├── index.html
├── package.json
├── install.py / setup.bat / setup.sh       # One-command local backend installer scripts
├── .env.example                            # VITE_API_BASE_URL & backend config placeholders
├── src/
│   ├── App.tsx                             # Root shell, tab routing, Basic state, toast & history drawer
│   ├── index.css                           # Global dark studio theme & utility scrollbars
│   ├── types/studio.ts                     # Shared TypeScript interfaces
│   ├── data/
│   │   ├── presets.ts                      # Basic presets, aspect ratios, quality caps, curated visuals
│   │   └── cinemaPresets.ts                # Pro models, genres, cameras, lenses, palettes, lighting
│   ├── hooks/useHardwareModels.ts          # Fetches hardware profile & models (with Tier 1 fallback)
│   ├── services/studioApi.ts               # REST client targeting local FastAPI backend
│   ├── utils/studioActions.ts              # Timecode, prompt compiler, downloads, localStorage helpers
│   ├── components/
│   │   ├── TopNav.tsx                      # Shared header & section switcher
│   │   ├── ControlSidebar.tsx              # Basic left sidebar
│   │   ├── PreviewCanvas.tsx               # Basic live monitor & toolbar
│   │   ├── HistoryDrawer.tsx               # Basic iteration history drawer
│   │   ├── pro/                            # Pro Cinema Studio workspace, dock, and 5 modals
│   │   ├── editor/EditorWorkspace.tsx      # Editor tab host (mounts CutStudio, keeps shared helpers)
│   │   └── export/ExportWorkspace.tsx      # Export settings, location picker & social overlay stage
│   └── cutstudio/                          # Full browser-based DaVinci-style Edit Page
│       ├── CutStudioApp.tsx                # Split-pane layout, playback clock, keyboard shortcuts
│       ├── store.ts                        # Zustand store, undo/redo transactions, playhead pub/sub
│       ├── types.ts                        # Integer-frame clip, track, media & effects models
│       ├── timecode.ts                     # HH:MM:SS:FF conversion, dB math, ID helpers
│       ├── operations.ts                   # Pure edit functions (split, trim, ripple, roll, snap)
│       ├── mediaUtils.ts                   # Video thumbnailing, waveform decoding, demo generator
│       ├── audioEngine.ts                  # AudioContext master clock, mixer graph & level meters
│       └── components/                     # MenuBar, MediaPool, Effects, Viewers, Timeline, Inspector, Mixer
└── backend/
    ├── API_CONTRACT.md                     # Frontend-to-backend REST & WebSocket contract
    ├── main.py                             # FastAPI entrypoint
    ├── config.py / state_store.py / job_queue.py
    ├── hardware_profiler.py                # CPU/RAM/GPU/VRAM/disk detection & tier classification
    ├── model_registry.json                 # Open-source video & image model registry
    ├── downloader.py / inference_engine.py / ffmpeg_service.py
    └── routers/                            # system, setup, basic, pro, editor, export
```

---

## 2. Basic Section

### What We Have
A streamlined single-column control sidebar paired with a responsive preview monitor (`src/components/ControlSidebar.tsx`, `src/components/PreviewCanvas.tsx`, and `src/components/HistoryDrawer.tsx`).

#### Left Control Sidebar (`360px` on desktop)
- **Input Mode:** Toggle between **Image** and **Video** modes.
- **Model Selector:**
  - Automatically populated from the hardware compatibility registry (`useHardwareModels`).
  - Incompatible models are visibly **greyed out and disabled**, displaying a tooltip and inline label showing the exact VRAM requirement shortfall.
  - Compatible recommended models are marked `· Recommended`.
- **Reference Upload Dropzone:** Drag-and-drop or browse for `JPG`, `PNG`, `MP3`, or `WAV` files. Displays thumbnail preview (for images) or an inline `<audio>` player (for audio) with file size and a remove button.
- **Prompt Input:** Multi-line prompt box with a **Sample tags** button that opens and appends curated cinematic style keywords (e.g., `35mm anamorphic`, `desaturated matte grade`, `slow dolly push`, `directional side light`, etc.).
- **Aspect Ratio:** Visual 5-button selector: `Auto` (Adaptive), `16:9` (Landscape), `9:16` (Vertical), `1:1` (Square), and `21:9` (Cinematic).
- **Duration:** `4s`, `8s`, `12s`, `16s` selector.
- **Quality & Format:**
  - **Video mode quality is strictly capped at `480p`, `720p`, `1080p`.**
  - Image mode allows `1080p`, `2K`, `4K`.
  - Output formats: `MP4`, `PNG`, `WEBM`.
- **Generate CTA:** High-contrast acid-lime **GENERATE** button with live status summary below (duration, quality, format, or active synthesis progress).

#### Preview Canvas & History
- **Header Actions:** `Download <format>`, `Export` (downloads workflow JSON metadata), `Upscale to 4K` (or `1080p` in Video mode), and `History` drawer toggle with count badge.
- **Dynamic Frame Stage:** Automatically resizes to match the selected aspect ratio using `ResizeObserver`. Shows subtle pan/zoom motion preview during playback.
- **Transport Controls:** Center play/pause overlay, scrub bar, `HH:MM:SS` timecode, ratio badge, mute toggle, and native fullscreen toggle.
- **History Drawer:** Persists up to 24 recent iterations in `localStorage`. Supports **restoring** any previous configuration (mode, model, prompt, aspect ratio, duration, quality, format, visual), deleting individual records, or clearing all history.

### How It Works
1. Changing mode between Image and Video resets incompatible quality selections (e.g., switching to Video ensures quality is within `480p`/`720p`/`1080p`).
2. Clicking **GENERATE** runs a staged progress sequence (`Preparing frames` → `Synthesizing motion` / `Rendering detail pass` → `Finalizing output`). In the current frontend preview build, it selects the best keyword/ratio-matched curated visual from `src/data/presets.ts` and saves the run into History.
3. When generated in **Video** mode, the resulting clip is automatically converted into an `EditorClip` and appended to the studio `mediaBin` and `timeline` so it is immediately available in **Editor** and **Export**.
4. **Upscale** runs an enhancement pass that upgrades output quality (`1080p` for Video, `4K` for Image) and updates the latest matching history entry.

---

## 3. Pro Section (Cinema Studio)

### What We Have
A full creative directing workspace (`src/components/pro/ProStudioWorkspace.tsx`) with a collapsible navigation rail, a floating nested composer dock (`ProComposerDock.tsx`), five interactive cinema configuration modals, and a compiled prompt engine.

#### Left Navigation Rail (Collapsible)
- **Home:** Showcase hero banner (3 overlapping tilted cards + headline), floating composer dock, live generation progress card, and latest generated output card with full **Compiled Backend Prompt** readout and copy button.
- **My generations:** Grid of all saved Pro outputs with favorite toggle, download, compiled prompt preview, and delete action.
- **My elements:** Browser-persisted library of reusable `@Characters`, `@Locations`, and `@Props`. Clicking any element attaches its `@tag` directly to the active shot prompt.
- **My favorites:** Filtered view of starred generations.
- **Projects:** Create and switch between named projects to organize generations.

#### Floating Composer Dock (`ProComposerDock.tsx`)
- **Left Mode Capsule:** Switches between **Image** and **Video** modes.
- **Video Mode — Top 5 Config Pills:**
  1. **References (`X/50`):** Opens Elements & References modal.
  2. **Film setup:** Opens Genre / Era / Tempo modal.
  3. **Camera:** Opens Camera body / Lens / Aperture / Movements modal.
  4. **Color palette:** Opens color grading preset & custom swatch modal with live color-chip preview.
  5. **Lighting:** Opens lighting preset & custom multi-light rig modal.
- **Scene Prompt & Bottom Controls Row:**
  - Prompt textarea supporting `@element` references and `#movement` tags.
  - Quick buttons for uploading references (`+`), inserting `@Elements` (`@`), and jumping to Camera setup.
  - **Open-Source Video / Image Model Popover:** Hardware-aware dropdown listing models from the registry. Incompatible models are disabled and greyed out with their exact VRAM/RAM shortfall reason.
  - **Resolution Popover:** Video strictly supports `480p`, `720p`, `1080p`; Image supports `1K`, `2K`, `4K`.
  - **Aspect Ratio Cycle Pill:** `16:9`, `21:9`, `9:16`, `1:1`.
  - **Duration Cycle Pill (Video):** `5s`, `10s`.
  - **Audio Toggle (Video):** `On` / `Off`.
  - **Batch Counter (Video):** `1/4` through `4/4`.
  - **GENERATE Button:** Acid-lime keycap button labeled **`₹0`** (local open-source execution indicator).
- **Image Mode:** Streamlined dock with prompt input, upload button, hardware-aware image model popover, aspect ratio, image resolution (`1K`/`2K`/`4K`), `+ Character` shortcut, `Lens` shortcut, and **`₹0` GENERATE** button.

#### The 5 Interactive Cinema Modals
1. **Elements & References (`ElementsModal.tsx`):**
   - Tabs for `uploads`, `presets`, `elements`, `generations`, and `liked`; categories for `all`, `characters`, `locations`, `props`.
   - Upload custom reference images, toggle/like elements, and use the built-in **Character Sheet Builder** (supports image upload, hardware-aware image model selection, traits, and prompt).
2. **Film Setup (`FilmSetupModal.tsx`):** Configures film **Genre**, **Era** (`Auto`, `1960s`, `1970s`, `1990s`, `Contemporary`, `Near Future`), and **Tempo** (`Auto`, `Contemplative`, `Measured`, `Urgent`, `Relentless`).
3. **Camera (`CameraModal.tsx`):** Configures **Camera Body**, **Lens**, **Aperture**, and ordered **Camera Movements** (appends `#MovementName` tags to the prompt when in Video mode).
4. **Color Palette (`ColorPaletteModal.tsx`):** 20+ curated grading palettes plus a custom palette builder (supports hex swatches and color sampling from uploaded images).
5. **Lighting (`LightingModal.tsx`):** Curated lighting presets plus a custom multi-light rig builder supporting up to 4 configurable lights.

### How It Works
1. Every selection made in the 5 modals updates structured configuration state (`filmSetup`, `camera`, `selectedPalette`, `selectedLighting`, `activeElements`).
2. When clicking **GENERATE**, `compileCinemaPrompt()` merges the raw prompt, attached `@elements`, `#cameraMovements`, film setup, optics, color palette, lighting setup, resolution, aspect ratio, duration, and audio state into one structured **Compiled Backend Prompt**.
3. The output card displays the preview frame alongside the exact compiled prompt (ready to copy or feed directly to a real inference model) and a summary footer (`Refs`, `Film`, `Cam`, `Grade`, `Light`).
4. Video generations are automatically added to the shared studio `mediaBin` and `timeline` for editing and export.
5. All Pro elements, custom palettes, custom lighting presets, generations, and projects persist in `localStorage`.

---

## 4. Editor Section (CutStudio)

The **Editor** tab hosts **CutStudio** (`src/cutstudio/`), a self-contained, browser-based, front-end-only non-linear video editor modeled closely after the **DaVinci Resolve Edit page**, scoped strictly inside the Editor tab without modifying the rest of Video Studio.

### Visual & Layout Design
- **Flat, high-density dark palette:** App background `#1B1B1F`, panels `#28282E`, toolbars `#212126`, borders `#0E0E10`, text `#C8C8CC`, secondary text `#85858C`, accent/playhead `#E64B3D`.
- **Color-coded clips:** Video `#4A7BA6`, Audio `#3F8F5F`, Title `#B08A5B`, Generator `#6E5A8A`; selected clips receive a `2px` `#E64B3D` outline.
- **No page scroll:** Fits inside the available viewport height (`min-h-0 flex-1 overflow-hidden`); only internal panels scroll using thin dark scoped scrollbars.
- **Tabular numerals:** Every timecode uses `HH:MM:SS:FF` integer-frame formatting at **24 fps** (default).
- **Resizable Split Panes:** Draggable 4px dividers resize the left column width, Media Pool vs. Effects vertical split, right Inspector width, upper vs. timeline vertical split, and docked Mixer width.
- **Note:** The DaVinci bottom page bar (`Media / Cut / Edit / Fusion / Color / Fairlight / Deliver`) was intentionally removed to maximize vertical space for the timeline.

### Workspace Structure (Top to Bottom)

#### 1. Menu Bar (`28px` — `MenuBar.tsx`)
Working dropdown menus with keyboard shortcut labels for:
- **File:** New Timeline, Load Demo Project, Import Media (disabled placeholders for Project Settings & standalone Export with tooltips).
- **Edit:** Undo, Redo, Cut, Copy, Paste, Select All, Delete (Leave Gap), Ripple Delete.
- **Trim:** Selection, Trim, Blade modes.
- **Timeline:** Split at Playhead, Add Video Transition, Add Video/Audio Track, Snapping, Linked Selection, Position Lock.
- **Clip:** Enable/Disable, Link/Unlink, Speed presets (`0.5x`, `1.0x`, `2.0x`).
- **Mark:** Mark In/Out (Source), Clear In/Out, Add Marker, Add Flag to Selected.
- **View:** Single Viewer toggle, Zoom to Fit, toggle Media Pool / Effects / Inspector / Mixer.
- **Playback:** Play/Pause, Stop, Loop, Start/End, Previous/Next Edit, ±1 Frame step.
- **Help:** Shortcut reference & quick demo loader.

#### 2. Panel Toggle Bar (`36px` — `PanelToggleBar.tsx`)
- **Left toggles:** `Media Pool`, `Effects`, `Index`, `Sound Library`
- **Center:** Click-to-edit **project name** and `"Edited"` status indicator
- **Right toggles:** `Mixer`, `Metadata`, `Inspector`

#### 3. Upper Area (~50% height, resizable)
- **Media Pool (`MediaPoolPanel.tsx`):**
  - Import video, audio, and image files via button or desktop drag-and-drop.
  - Automatically reads real duration and dimensions, generates a 6-frame video thumbnail strip via offscreen `<video>`/`<canvas>`, and extracts real audio waveform peaks via `AudioContext.decodeAudioData`.
  - Features **bins (folders)** with create/rename/delete, search bar, sort (`Name`, `Type`, `Duration`), Grid/List view toggle, **hover-scrub** over video thumbnails, double-click to open in Source Viewer, drag to timeline, and a **Studio (`N`)** shortcut to pull clips generated in Basic/Pro.
- **Effects Panel (`EffectsPanel.tsx`):**
  - Folder categories: `Video Transitions`, `Audio Transitions`, `Titles`, `Generators`, `Filters`.
  - Working draggable (and double-click-to-apply) items:
    - **Video Transitions:** `Cross Dissolve`, `Dip to Color`, `Wipe`
    - **Audio Transitions:** `Audio Cross Fade`
    - **Titles:** `Text`, `Lower Third`
    - **Generators:** `Solid Color`
    - **Filters:** `Blur`, `Brightness/Contrast`, `Saturation`, `Black & White`
- **Secondary Panels (`SecondaryPanels.tsx`):**
  - **Index:** Lists all timeline clips and markers; click any entry to jump directly to it.
  - **Sound Library:** Built-in synthesized WAV effects (`Warm Ambient Pad`, `Low Rhythm Pulse`, `Transition Whoosh`, `Bright Title Chime`, `Crisp Shutter Click`) with instant preview and add-to-timeline buttons.
  - **Metadata:** Displays quick clip metrics (In, Out, Speed, Dimensions, File Size).
- **Source & Timeline Viewers (`ViewersArea.tsx`):**
  - Dual side-by-side layout with a toggle to switch to a **single Timeline viewer**.
  - Both include clip/timeline name, zoom selector (`Fit`, `50%`, `100%`), `HH:MM:SS:FF` timecode, scrub bar, and full transport controls (First Frame, Reverse, Stop, Play/Pause, Last Frame, Loop).
  - **Source Viewer:** Mark In (`I`) and Out (`O`) points with highlighted range bar; drag the marked range directly onto the timeline (or click `To TL`).
  - **Timeline Viewer (HTML5 `<canvas>` compositor, `1280×720`):** Composites all enabled video tracks from bottom (`V1`) to top (`V2+`), applying transforms, cropping, blend modes, opacity, fade in/out, filters, transitions (`Cross Dissolve`, `Dip to Color`, `Wipe`), titles (`Text`, `Lower Third`), and solid color generators.
  - **On-Canvas Transform Handles:** Selecting a video clip while paused renders a crisp `#E64B3D` bounding box with drag-to-**move**, corner handles to **scale**, and a top handle to **rotate** (each completed drag commits as a single undo step).
- **Inspector (`InspectorPanel.tsx`):**
  - Tabs: `Video`, `Audio`, `Effects`, `Transition`, `Image`, `File`. Displays `"Nothing to inspect"` when empty.
  - Collapsible sections with per-section enable toggles and reset buttons.
  - DaVinci-style **scrubbable numeric inputs (`ScrubNumber.tsx`)**: click to type exact values, drag horizontally to scrub, double-click to reset.
  - **Video:** Title text/subtitle/font/size/colors/alignment/position (for titles), Solid Color picker (for generators), Transform (Zoom X/Y with link, Position X/Y, Rotation, Anchor X/Y, Flip H/V), Cropping (`left`/`right`/`top`/`bottom`), Composite (8 blend modes + opacity), Speed Change (`0.25x`–`4x`).
  - **Audio:** Volume (`-48` to `+12 dB`), Pan (`-1` to `+1`), Fade In/Out (frames).
  - **Effects:** Live sliders/toggles/delete for every attached filter.
  - **Transition:** Type dropdown, duration in frames, Dip Color picker, remove button.
  - **File:** Resolution, duration, source start, MIME type, and file size.

#### 4. Timeline Toolbar (`36px` — `TimelineToolbar.tsx`)
Selection (`A`), Trim (`T`), Blade (`B`), Insert (`F9`), Overwrite (`F10`), Replace (`F11`), Snapping (`N`), Linked Selection, Position Lock, Flag, Marker (`M`), Undo/Redo, Zoom to Fit (`Shift+Z`), Zoom Slider, Master Mute, and Master Volume Slider.

#### 5. Multi-Track Timeline (`TimelinePanel.tsx`) & Docked Mixer (`MixerPanel.tsx`)
- **Tracks:** Starts with `V2`, `V1` stacked upward and `A1`, `A2` stacked downward from a central divider. Add (`+V` / `+A`), delete, rename (double-click), and resize track height by dragging each header's bottom edge.
- **Track Headers:** Auto-Select (`AS`), Lock/Unlock, Video Enable/Disable eye toggle, Audio Solo (`S`) & Mute (`M`). Vertically scroll-synced with the track lanes.
- **Ruler & Playhead:** Large current timecode readout (`#E64B3D`) at top left, adaptive major/minor ruler ticks, draggable marker icons, and a red-orange playhead moved via direct DOM ref updates (`subscribePlayhead`) so scrubbing and playback **never re-render every clip**.
- **Editing Features:**
  - Drag clips within or across same-kind tracks with **snapping** (clip edges, playhead, markers) and a visible yellow snap guide line.
  - Overwrite semantics prevent clips from ever overlapping on one track.
  - Trim clip edges (never beyond available source media bounds).
  - **Trim mode (`T`)** performs ripple trims on open edges and **roll edits** on shared cut points.
  - **Blade mode (`B`)** splits clips at the click frame, including linked audio.
  - Top-corner **fade handles** with visual diagonal fade overlays.
  - Multi-select via Shift/Ctrl-click or **marquee drag selection**.
  - Linked video + audio move/split/trim together when Linked Selection is active.
  - **Right-click Context Menu:** Cut, Copy, Paste, Split at Playhead, Delete (Leave Gap), Ripple Delete, Link/Unlink, Enable/Disable, Speed presets, and 9 Clip Color presets.
  - `Ctrl+Scroll` scrolls horizontally; `Alt+Scroll` zooms around the cursor.
- **Docked Audio Mixer (`MixerPanel.tsx`):** One channel strip per audio track plus a **Main** bus, with pan slider, Solo/Mute buttons, vertical dB fader, and live RMS level meters driven by `AnalyserNode` during playback.

### Core Engine & Architecture (`src/cutstudio/`)
- **Integer-Frame Data Model (`types.ts`):** All timeline positions and durations are stored as integer frames (default `24 fps`) to prevent floating-point drift.
- **Pure Edit Operations (`operations.ts`):** `splitClipsAtFrame`, `trimClipEdge`, `rollEditCutPoint`, `overwriteClips`, `insertClips`, `deleteClipsLeaveGap`, `rippleDeleteClips`, `findSnapFrame`, `upsertTransitionAtCut`, and `expandLinkedClipIds` are strictly separated from React components.
- **Master Playback Clock (`audioEngine.ts`):** Single `AudioContext.currentTime` clock schedules decoded `AudioBuffer` sources with per-clip gain, pan, speed, fade-in/out, and audio cross-fade ramps routed through per-track Gain → StereoPanner → Analyser → Master Gain → Analyser. Video `<video>` elements sync to this master clock during canvas compositing.
- **Undo/Redo Transactions (`store.ts`):** `beginTransaction()` / `commitTransaction()` ensure one completed drag (move, trim, roll, fade, transform gizmo, scrub slider) produces exactly **one undo step** (up to 80 snapshots).
- **Empty State & Demo Project (`mediaUtils.ts`):** Opens empty with clear **Import Media** and **Load demo project** prompts. Loading the demo synthesizes three 1280×720 slate images via offscreen canvas, a lower-third title clip, a cross dissolve transition, and a real 12-second ambient chord `.wav` blob generated entirely in browser memory (no external URLs).

### Keyboard Shortcuts (Editor Active)
| Key | Action |
| --- | --- |
| `Space` | Play / Pause |
| `J` / `K` / `L` | Shuttle reverse / Stop / Shuttle forward (`±1x`, `±2x`, `±4x`) |
| `Left` / `Right` | Step 1 frame (`Shift` = 1 second) |
| `Up` / `Down` | Jump to previous / next edit point |
| `Home` / `End` | Go to start / end of timeline |
| `I` / `O` | Mark In / Out in Source Viewer |
| `A` / `T` / `B` | Selection / Trim / Blade tool |
| `N` / `M` | Toggle Snapping / Add Marker |
| `F9` / `F10` / `F11` | Insert / Overwrite / Replace |
| `Ctrl/Cmd+B` | Split at playhead |
| `Ctrl/Cmd+T` | Add default Cross Dissolve at nearest cut |
| `Backspace` / `Delete` | Delete (leave gap) / Ripple delete |
| `D` | Enable / Disable selected clip |
| `Ctrl/Cmd+Z` / `Ctrl/Cmd+Shift+Z` | Undo / Redo |
| `Ctrl/Cmd+C` / `X` / `V` / `A` | Copy / Cut / Paste / Select All |
| `Shift+Z` | Zoom timeline to fit |

---

## 5. Export Section

### What We Have
A two-column export & social preview workspace (`src/components/export/ExportWorkspace.tsx`) sharing the exact `360px` sidebar width and divider alignment with the top platform selector bar.

#### Top Platform Selector Bar
- Aligned to the `360px` sidebar divider:
  - Left: `EXPORT SETTINGS` header
  - Right: Platform preset pills (**Custom Export**, **YouTube**, **Instagram**, **TikTok**) + **Overlay On / Off** toggle button.
- Selecting a platform automatically updates the default aspect ratio, recommended bitrate, and turns social overlays on (or off for Custom Export).

#### Left Export Settings Sidebar (`360px`)
1. **Aspect Ratios:** `16:9`, `9:16`, `4:5`, `1:1`, `21:9`.
2. **Format & Resolution:**
   - Formats: `MP4 (H.264)`, `MP4 (H.265)`, `WEBM (VP9)`, `MOV (ProRes)`.
   - Resolution strictly capped at `480p`, `720p`, `1080p`.
3. **Bitrate:** Slider (`2–60 Mbps`), quick preset chips (`4M`, `8M`, `12M`, `16M`, `24M`, `35M`, `50M`), and live estimated file size + total duration readout.
4. **Social Preview Info (shown for YouTube / Instagram / TikTok):** Editable `@username` handle and caption/description textarea that update the live preview overlay instantly.
5. **Export Controls:**
   - **File Name:** Text input with automatic extension suffix (`.mp4`, `.webm`, `.mov`).
   - **Location Picker:** Editable path with dropdown menu of quick locations (`Downloads / Video Studio`, `Downloads`, `Desktop`, `Documents`, `Videos`, `Movies`) and a **Browse folder** button.
     - Uses `showDirectoryPicker` when available outside cross-origin iframes (and writes directly to the chosen folder when permitted).
     - Safely falls back to `<input webkitdirectory>` or the in-app quick location menu when running inside sandboxed preview iframes.
   - **EXPORT Button:** Acid-lime button with progress bar that exports the metadata JSON and active clip asset.

#### Right Live Preview Stage & Authentic Social Overlays
Displays the current timeline frame with editor CSS filters and text overlays preserved, wrapped inside platform-accurate UI overlays so creators can check safe zones before posting:
- **Custom Export:** Dashed safe-area guide showing aspect ratio & resolution.
- **Instagram Reels:** Top `Reels` badge, right action rail (interactive Like, Comment, Repost, Share, Save, More), bottom-left avatar, `@handle`, interactive Follow/Following toggle, caption, and audio track ticker.
- **TikTok:** Top `Following / For You` tabs, right rail (avatar + Follow `+`, interactive Like, Comment, Bookmark, Repost, Share), bottom-left `@handle`, caption, and Original Sound ticker.
- **YouTube (Vertical / Shorts):** `Shorts` badge, right rail (interactive Like, Dislike, Comment, Repost, Share, Save), bottom-left avatar, `@handle`, interactive Subscribe button, and caption.
- **YouTube (Landscape):** Player progress bar (`HD · <resolution>` + live timecode) plus a YouTube-style metadata bar below the player with description, channel avatar, subscriber count, Subscribe button, and action controls.

---

## 6. Hardware Detection & Model Registry

### Registry (`backend/model_registry.json`) & Profiler (`backend/hardware_profiler.py`)
Every video and image model is evaluated against the detected CPU, RAM, GPU, CUDA version, VRAM, and free disk space, returning:
```json
{
  "id": "wan-2.2-ti2v-5b-offload",
  "name": "Wan 2.2 TI2V-5B (Offload/FP8)",
  "type": "video",
  "min_vram_gb": 8,
  "min_ram_gb": 24,
  "disk_size_gb": 11.4,
  "compatible": true,
  "recommended": true,
  "disabled_reason": null,
  "installed": false,
  "download_progress": 0
}
```

#### Registered Models
| Model | Type | Quantization / Engine | Min VRAM | Min RAM | Tier | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| Wan 2.1 T2V-1.3B | Video | FP16 (Diffusers) | 6 GB | 16 GB | 1 | Low-VRAM entry point (`480p`) |
| Wan 2.2 TI2V-5B (Offload/FP8) | Video | FP8 Offload (Diffusers) | 8 GB | 24 GB | 1 | Unified T2V/I2V (`480p`/`720p`) |
| MiniMax H3 (GGUF Low-VRAM 480p) | Video | Q4_K_M (GGUF) | 8 GB | 28 GB | 1 | Pruned 20B + stereo audio (`480p`) |
| Wan 2.2 TI2V-5B (Full) | Video | BF16 (Diffusers) | 16 GB | 32 GB | 2 | Full precision, no offloading |
| HunyuanVideo 1.5 (8.3B) | Video | FP8 Offload (Diffusers) | 16 GB | 32 GB | 2 | `480p` / `720p` / `1080p` |
| MiniMax H3 (INT8) | Video | INT8 (ComfyUI headless) | 18 GB | 48 GB | 2 | Omni-reference + stereo audio |
| LTX-2.5 (22B) | Video | BF16 (Diffusers) | 32 GB | 64 GB | 3 | Multi-shot + native audio |
| Wan 2.2 A14B (27B MoE) | Video | BF16 (Diffusers) | 32 GB | 64 GB | 3 | Cinematic MoE (`480p`/`720p`) |
| MiniMax H3 (Full BF16) | Video | BF16 (Diffusers) | 48 GB | 96 GB | 3 | Full 33B omni-reference + audio |
| Flux.1 Schnell (GGUF Q4) | Image | Q4_K_M (GGUF) | 6 GB | 16 GB | 1 | Fast 4-step stills & character sheets |
| SDXL Lightning (FP16) | Image | FP16 (Diffusers) | 6 GB | 16 GB | 1 | Lightweight rapid stills |
| Flux.1 Dev (FP8) | Image | FP8 (Diffusers) | 12 GB | 32 GB | 2 | High-fidelity reference generation |

### Frontend Fallback (`src/hooks/useHardwareModels.ts`)
- Calls `GET /api/system/hardware-and-models` on load.
- If the local Python backend is offline (such as in browser-only preview), the app seamlessly falls back to a Tier 1 reference profile so the UI remains usable and hardware grey-out rules still display accurately.

---

## 7. Local Python Backend & Installer

Located under `/backend/` with one-command root installers (`/install.py`, `/setup.bat`, `/setup.sh`). Full endpoint schemas live in `backend/API_CONTRACT.md`.

### Modules
- **`main.py`:** FastAPI server with CORS, static `/storage` serving, router registration, and `WS /ws/jobs/{job_id}` progress streaming.
- **`hardware_profiler.py`:** Probes CPU model/cores/threads, RAM, NVIDIA GPU/CUDA/VRAM (`pynvml` / `torch`), and disk space; falls back cleanly on CPU-only machines.
- **`job_queue.py`:** Async background job runner broadcasting queued/running/completed/failed progress events over WebSockets.
- **`downloader.py`:** Smart Hugging Face model downloader tracking download progress and local disk availability.
- **`inference_engine.py`:** Modular pluggable runner supporting Diffusers / GGUF / ComfyUI headless configurations.
- **`ffmpeg_service.py`:** Video trimming, splitting, merging, speed/filter/text-overlay rendering, and final platform export encoding.
- **`state_store.py`:** Local JSON persistence for backend history, elements, palettes, lighting presets, projects, and timelines.
- **Routers (`/backend/routers/`):**
  - `system.py` — Health & hardware/model registry
  - `setup.py` — Dependency check, model downloads, deletion
  - `basic.py` — Upload, generate, upscale, history, download
  - `pro.py` — Prompt compile, generate, elements, character sheets, palettes, lighting, projects
  - `editor.py` — Upload, trim, split, merge, render-clip, timeline persistence
  - `export.py` — File size estimate, FFmpeg render, attachment streaming

### One-Command Installers
- **`install.py`**, **`setup.sh`** (macOS/Linux), **`setup.bat`** (Windows): Check Python, CUDA, PyTorch, FFmpeg, and core ML dependencies, prepare storage directories, and launch the backend environment.

---

## 8. Browser Preview vs. Local Backend Summary

| Capability | In Browser (No Backend) | With Local Python Backend |
| --- | --- | --- |
| **Basic & Pro UI / Modals / Prompt Compiler** | Fully interactive; persisted in `localStorage` | Same UI, backed by `/api/basic/*` & `/api/pro/*` |
| **Basic & Pro Generation** | Simulated staged progress selecting curated studio visuals | Queued inference jobs with live WebSocket progress |
| **Hardware Model Compatibility** | Tier 1 reference fallback greys out heavy models | Live `psutil` / `torch` / `pynvml` detection |
| **Editor (CutStudio)** | 100% real browser-side editing, canvas compositing, Web Audio playback, waveforms, thumbnails, undo/redo, demo WAV/slate generator | Optional FFmpeg server-side render endpoints |
| **Export** | Real live overlays, size calculation, JSON + frame download / directory picker write | Full FFmpeg encoding & file stream download |
