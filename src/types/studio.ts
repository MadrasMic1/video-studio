export enum StudioTab {
  Basic = 'basic',
  Pro = 'pro',
  Editor = 'editor',
  Export = 'export',
}

export enum InputMode {
  Image = 'image',
  Video = 'video',
}

export type AspectRatio = 'auto' | '16:9' | '9:16' | '1:1' | '21:9';

export type DurationSeconds = 4 | 8 | 12 | 16;

export type QualityPreset = '480p' | '720p' | '1080p' | '2K' | '4K';

export type OutputFormat = 'MP4' | 'PNG' | 'WEBM';

export type GenerationStatus = 'idle' | 'generating' | 'ready' | 'upscaling';

export interface UploadedAsset {
  name: string;
  size: number;
  mimeType: string;
  kind: 'image' | 'audio';
  previewUrl: string;
}

export interface CuratedVisual {
  id: string;
  title: string;
  subtitle: string;
  src: string;
  naturalRatio: Exclude<AspectRatio, 'auto'>;
  keywords: string[];
}

export interface IterationRecord {
  id: string;
  createdAt: string;
  prompt: string;
  mode: InputMode;
  model: string;
  aspectRatio: AspectRatio;
  duration?: DurationSeconds;
  quality: QualityPreset;
  format: OutputFormat;
  visualId: string;
  isUpscaled: boolean;
}

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
}

/* ==================== PRO CINEMA STUDIO TYPES ==================== */

export type ProNavSection =
  | 'home'
  | 'generations'
  | 'elements'
  | 'favorites'
  | 'projects';

export type ProModalType =
  | null
  | 'elements'
  | 'filmSetup'
  | 'camera'
  | 'colorPalette'
  | 'lighting';

export type ElementCategory = 'all' | 'characters' | 'locations' | 'props';

export type ElementSourceTab =
  | 'uploads'
  | 'presets'
  | 'elements'
  | 'generations'
  | 'liked';

export interface CharacterTraits {
  emotion: string;
  hair: string;
  build: string;
  outfit: string;
}

export interface StudioElement {
  id: string;
  name: string;
  tag: string;
  category: Exclude<ElementCategory, 'all'>;
  thumbnail: string;
  description: string;
  source: 'preset' | 'custom' | 'upload';
  traits?: CharacterTraits;
  isLiked?: boolean;
}

export interface FilmSetupState {
  genre: string;
  era: string;
  tempo: string;
}

export interface CameraConfigState {
  camera: string;
  lens: string;
  aperture: string;
  movements: string[];
}

export interface ColorPalettePreset {
  id: string;
  name: string;
  description: string;
  swatches: string[];
  thumbnail: string;
  isCustom?: boolean;
}

export interface LightingPreset {
  id: string;
  name: string;
  description: string;
  thumbnail: string;
  isCustom?: boolean;
}

export interface ProGenerationResult {
  id: string;
  createdAt: string;
  mode: InputMode;
  model: string;
  rawPrompt: string;
  compiledPrompt: string;
  aspectRatio: string;
  resolution: string;
  duration?: string;
  audioOn?: boolean;
  batchCount: number;
  visualSrc: string;
  visualTitle: string;
  isFavorite: boolean;
  projectId: string | null;
  summary: {
    references: number;
    filmSetup: string;
    camera: string;
    colorPalette: string;
    lighting: string;
  };
}

export interface StudioProject {
  id: string;
  name: string;
  createdAt: string;
}

/* ==================== EDITOR & EXPORT TYPES ==================== */

export type EditorTransition = 'none' | 'fade' | 'dissolve' | 'wipe';

export type EditorFilterPreset = 'normal' | 'matte' | 'noir' | 'warm' | 'cool';

export type TextPosition = 'top' | 'center' | 'bottom';

export interface EditorClip {
  id: string;
  source: 'basic' | 'pro' | 'upload';
  title: string;
  src: string;
  aspectRatio: string;
  baseDuration: number; // original clip length in seconds
  trimStart: number; // seconds trimmed from start
  trimEnd: number; // seconds trimmed from end (relative to baseDuration)
  speed: number; // e.g. 0.25, 0.5, 0.75, 1, 1.5, 2
  volume: number; // 0-100
  brightness: number; // 50-150
  contrast: number; // 50-150
  saturation: number; // 0-200
  filter: EditorFilterPreset;
  overlayText: string;
  overlayPosition: TextPosition;
  overlaySize: number; // px relative scale
  transition: EditorTransition;
  createdAt: string;
}

export type ExportPlatform = 'custom' | 'youtube' | 'instagram' | 'tiktok';

export type ExportFormat = 'MP4 (H.264)' | 'MP4 (H.265)' | 'WEBM (VP9)' | 'MOV (ProRes)';

export type ExportAspectRatio = '16:9' | '9:16' | '1:1' | '4:5' | '21:9';

/* ==================== BACKEND HARDWARE & MODEL REGISTRY TYPES ==================== */

export interface HardwareSpecs {
  cpu_model: string;
  physical_cores: number;
  logical_threads: number;
  ram_total_gb: number;
  ram_available_gb: number;
  gpu_name: string;
  cuda_version: string | null;
  vram_total_gb: number;
  disk_free_gb: number;
  tier: 1 | 2 | 3;
}

export interface RegistryModel {
  id: string;
  name: string;
  type: 'video' | 'image';
  min_vram_gb: number;
  min_ram_gb: number;
  disk_size_gb: number;
  compatible: boolean;
  recommended: boolean;
  disabled_reason: string | null;
  installed: boolean;
  download_progress: number;
  notes?: string;
}

export interface HardwareModelsResponse {
  hardware: HardwareSpecs;
  models: RegistryModel[];
}

export interface JobProgressEvent {
  job_id: string;
  status: 'queued' | 'running' | 'completed' | 'failed';
  progress: number;
  stage: string;
  preview_url?: string | null;
  result?: Record<string, unknown> | null;
  error?: string | null;
}
