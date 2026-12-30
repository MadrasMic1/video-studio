export enum StudioTab {
  Basic = 'basic',
  Pro = 'pro',
}

export enum InputMode {
  Image = 'image',
  Video = 'video',
}

export type AspectRatio = 'auto' | '16:9' | '9:16' | '1:1' | '21:9';

export type DurationSeconds = 4 | 8 | 12 | 16;

export type QualityPreset = '1080p' | '2K' | '4K';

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
