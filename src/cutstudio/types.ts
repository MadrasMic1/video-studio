export const DEFAULT_FPS = 24;
export const DEFAULT_WIDTH = 1280;
export const DEFAULT_HEIGHT = 720;

export const COLORS = {
  appBg: '#1B1B1F',
  panelBg: '#28282E',
  toolbarBg: '#212126',
  border: '#0E0E10',
  text: '#C8C8CC',
  textSecondary: '#85858C',
  textActive: '#FFFFFF',
  accent: '#E64B3D',
  clipVideo: '#4A7BA6',
  clipAudio: '#3F8F5F',
  clipTitle: '#B08A5B',
  clipGenerator: '#6E5A8A',
} as const;

export type MediaKind = 'video' | 'audio' | 'image' | 'title' | 'generator';
export type TrackKind = 'video' | 'audio';
export type ToolMode = 'select' | 'trim' | 'blade';
export type InspectorTab = 'video' | 'audio' | 'effects' | 'transition' | 'image' | 'file';
export type BlendMode =
  | 'normal'
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'darken'
  | 'lighten'
  | 'color-dodge'
  | 'color-burn';

export type EffectType =
  | 'blur'
  | 'brightness-contrast'
  | 'saturation'
  | 'black-and-white';

export type TransitionType = 'cross-dissolve' | 'dip-to-color' | 'wipe' | 'audio-cross-fade';

export interface Transform {
  enabled: boolean;
  zoomX: number;
  zoomY: number;
  zoomLinked: boolean;
  posX: number; // pixels in timeline space (relative to center)
  posY: number;
  rotation: number; // degrees
  anchorX: number; // normalized offset -0.5..0.5
  anchorY: number;
  flipX: boolean;
  flipY: number extends never ? boolean : boolean;
}

export interface Crop {
  enabled: boolean;
  left: number; // 0..100 %
  right: number;
  top: number;
  bottom: number;
}

export interface Composite {
  enabled: boolean;
  blendMode: BlendMode;
  opacity: number; // 0..100
}

export interface TitleConfig {
  text: string;
  subtitle?: string;
  variant: 'text' | 'lower-third';
  fontFamily: string;
  fontSize: number;
  color: string;
  backgroundColor: string;
  align: 'left' | 'center' | 'right';
  posX: number; // -0.5..0.5 normalized
  posY: number; // -0.5..0.5 normalized
}

export interface GeneratorConfig {
  kind: 'solid-color';
  color: string;
}

export interface EffectInstance {
  id: string;
  type: EffectType;
  name: string;
  enabled: boolean;
  params: Record<string, number | string | boolean>;
}

export interface MediaBin {
  id: string;
  name: string;
  parentId: string | null;
}

export interface MediaItem {
  id: string;
  name: string;
  kind: MediaKind;
  binId: string;
  url: string;
  durationFrames: number;
  width: number;
  height: number;
  fps: number;
  mimeType: string;
  fileSize: number;
  hasAudio: boolean;
  thumbnails: string[]; // data URLs
  waveform?: number[]; // normalized peak values 0..1 (length ~240)
  generatedColor?: string; // for demo/solid fallback
  titleTemplate?: TitleConfig;
  generatorConfig?: GeneratorConfig;
  createdAt: number;
  isDemo?: boolean;
}

export interface Track {
  id: string;
  name: string;
  kind: TrackKind;
  order: number; // 0 closest to divider, increasing outward
  height: number;
  locked: boolean;
  autoSelect: boolean;
  enabled: boolean; // video eye toggle
  solo: boolean; // audio solo
  muted: boolean; // audio mute
  volumeDb: number; // audio fader dB (-48..+12)
  pan: number; // -1..1
}

export interface Clip {
  id: string;
  name: string;
  mediaId: string;
  trackId: string;
  startFrame: number;
  durationFrames: number;
  sourceInFrame: number;
  speed: number; // 0.25..4
  linkedGroupId: string | null;
  enabled: boolean;
  color?: string;
  transform: Transform;
  crop: Crop;
  composite: Composite;
  volume: number; // linear dB (-48..+12)
  pan: number; // -1..1
  fadeIn: number; // frames
  fadeOut: number; // frames
  effects: EffectInstance[];
  titleConfig?: TitleConfig;
  generatorConfig?: GeneratorConfig;
  kind: MediaKind;
  audioEnabled?: boolean;
}

export interface Transition {
  id: string;
  trackId: string;
  type: TransitionType;
  cutFrame: number;
  durationFrames: number;
  fromClipId: string | null;
  toClipId: string | null;
  color?: string; // for dip-to-color
}

export interface Marker {
  id: string;
  frame: number;
  name: string;
  note: string;
  color: string;
}

export interface Flag {
  id: string;
  clipId: string;
  color: string;
  note: string;
}

export interface PanelVisibility {
  mediaPool: boolean;
  effects: boolean;
  index: boolean;
  soundLibrary: boolean;
  mixer: boolean;
  metadata: boolean;
  inspector: boolean;
}

export interface PanelSizes {
  leftWidth: number;
  mediaPoolRatio: number; // 0..1 share of left column
  inspectorWidth: number;
  upperHeightRatio: number; // 0..1 of workspace area
  mixerWidth: number;
}

export interface ProjectSnapshot {
  tracks: Track[];
  clips: Clip[];
  transitions: Transition[];
  markers: Marker[];
  flags: Flag[];
}

export type ClipColorPreset = {
  id: string;
  label: string;
  hex: string;
};

export const CLIP_COLOR_PRESETS: ClipColorPreset[] = [
  {id: 'default', label: 'Default', hex: ''},
  {id: 'blue', label: 'Steel Blue', hex: '#4A7BA6'},
  {id: 'green', label: 'Sage Green', hex: '#3F8F5F'},
  {id: 'tan', label: 'Warm Tan', hex: '#B08A5B'},
  {id: 'red', label: 'Crimson', hex: '#B24A44'},
  {id: 'purple', label: 'Plum', hex: '#7A5B9B'},
  {id: 'teal', label: 'Teal', hex: '#3B8A8C'},
  {id: 'yellow', label: 'Ochre', hex: '#B6933E'},
  {id: 'pink', label: 'Rose', hex: '#A85778'},
];

export const EFFECT_CATALOG: {
  id: string;
  category: 'Video Transitions' | 'Audio Transitions' | 'Titles' | 'Generators' | 'Filters';
  name: string;
  kind: 'transition' | 'title' | 'generator' | 'filter';
  transitionType?: TransitionType;
  effectType?: EffectType;
  titleVariant?: 'text' | 'lower-third';
  description: string;
}[] = [
  {
    id: 'tr-cross-dissolve',
    category: 'Video Transitions',
    name: 'Cross Dissolve',
    kind: 'transition',
    transitionType: 'cross-dissolve',
    description: 'Smooth opacity blend across a cut point',
  },
  {
    id: 'tr-dip-color',
    category: 'Video Transitions',
    name: 'Dip to Color',
    kind: 'transition',
    transitionType: 'dip-to-color',
    description: 'Fade through black or a chosen color',
  },
  {
    id: 'tr-wipe',
    category: 'Video Transitions',
    name: 'Wipe',
    kind: 'transition',
    transitionType: 'wipe',
    description: 'Horizontal directional wipe reveal',
  },
  {
    id: 'tr-audio-crossfade',
    category: 'Audio Transitions',
    name: 'Audio Cross Fade',
    kind: 'transition',
    transitionType: 'audio-cross-fade',
    description: 'Smooth equal-power cross fade between audio clips',
  },
  {
    id: 'title-text',
    category: 'Titles',
    name: 'Text',
    kind: 'title',
    titleVariant: 'text',
    description: 'Clean customizable overlay title',
  },
  {
    id: 'title-lower-third',
    category: 'Titles',
    name: 'Lower Third',
    kind: 'title',
    titleVariant: 'lower-third',
    description: 'Styled name and subtitle bar',
  },
  {
    id: 'gen-solid-color',
    category: 'Generators',
    name: 'Solid Color',
    kind: 'generator',
    description: 'Flat matte color generator clip',
  },
  {
    id: 'fx-blur',
    category: 'Filters',
    name: 'Blur',
    kind: 'filter',
    effectType: 'blur',
    description: 'Gaussian blur filter',
  },
  {
    id: 'fx-brightness-contrast',
    category: 'Filters',
    name: 'Brightness/Contrast',
    kind: 'filter',
    effectType: 'brightness-contrast',
    description: 'Adjust luminance and contrast',
  },
  {
    id: 'fx-saturation',
    category: 'Filters',
    name: 'Saturation',
    kind: 'filter',
    effectType: 'saturation',
    description: 'Adjust color intensity',
  },
  {
    id: 'fx-bw',
    category: 'Filters',
    name: 'Black & White',
    kind: 'filter',
    effectType: 'black-and-white',
    description: 'Monochrome desaturation look',
  },
];

export const DEFAULT_TRANSFORM: Transform = {
  enabled: true,
  zoomX: 1,
  zoomY: 1,
  zoomLinked: true,
  posX: 0,
  posY: 0,
  rotation: 0,
  anchorX: 0,
  anchorY: 0,
  flipX: false,
  flipY: false,
};

export const DEFAULT_CROP: Crop = {
  enabled: true,
  left: 0,
  right: 0,
  top: 0,
  bottom: 0,
};

export const DEFAULT_COMPOSITE: Composite = {
  enabled: true,
  blendMode: 'normal',
  opacity: 100,
};
