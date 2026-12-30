import {
  CameraConfigState,
  ColorPalettePreset,
  CuratedVisual,
  EditorClip,
  FilmSetupState,
  InputMode,
  IterationRecord,
  LightingPreset,
  OutputFormat,
  ProGenerationResult,
  StudioElement,
  StudioProject,
} from '../types/studio';

const HISTORY_STORAGE_KEY = 'ai_video_studio_basic_history_v2';
const PRO_STORAGE_KEY = 'ai_video_studio_pro_state_v1';
const EDITOR_STORAGE_KEY = 'ai_video_studio_editor_state_v1';
const MAX_HISTORY_ITEMS = 24;

export function loadHistoryFromStorage(): IterationRecord[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, MAX_HISTORY_ITEMS) : [];
  } catch {
    return [];
  }
}

export function saveHistoryToStorage(items: IterationRecord[]): void {
  try {
    window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(items.slice(0, MAX_HISTORY_ITEMS)));
  } catch {
    // Ignore storage quota or private mode issues.
  }
}

export interface PersistedProData {
  elements?: StudioElement[];
  palettes?: ColorPalettePreset[];
  lightingPresets?: LightingPreset[];
  generations?: ProGenerationResult[];
  projects?: StudioProject[];
}

export function loadProDataFromStorage(): PersistedProData {
  try {
    const raw = window.localStorage.getItem(PRO_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as PersistedProData) : {};
  } catch {
    return {};
  }
}

export function saveProDataToStorage(data: PersistedProData): void {
  try {
    window.localStorage.setItem(PRO_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors gracefully.
  }
}

export interface PersistedEditorState {
  mediaBin?: EditorClip[];
  timeline?: EditorClip[];
}

export function loadEditorStateFromStorage(): PersistedEditorState {
  try {
    const raw = window.localStorage.getItem(EDITOR_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as PersistedEditorState) : {};
  } catch {
    return {};
  }
}

export function saveEditorStateToStorage(state: PersistedEditorState): void {
  try {
    window.localStorage.setItem(EDITOR_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully.
  }
}

export function formatTimecode(seconds: number): string {
  const clamped = Math.max(0, seconds);
  const mins = Math.floor(clamped / 60);
  const secs = Math.floor(clamped % 60);
  const tenths = Math.floor((clamped % 1) * 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatRelativeTimestamp(iso: string): string {
  const date = new Date(iso);
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  return date.toLocaleDateString(undefined, {month: 'short', day: 'numeric'});
}

function triggerAnchorDownload(href: string, filename: string): void {
  const link = document.createElement('a');
  link.href = href;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export async function downloadVisualFrame(
  visual: CuratedVisual,
  customImageUrl: string | null,
  format: OutputFormat,
  isUpscaled: boolean,
): Promise<{filename: string; usedStillFallback: boolean}> {
  const sourceUrl = customImageUrl ?? visual.src;
  const slug = visual.id.replace(/[^a-z0-9-]+/gi, '-').toLowerCase();
  const resTag = isUpscaled ? '4k' : 'preview';
  const usedStillFallback = format === 'MP4' || format === 'WEBM';
  const ext = format === 'PNG' ? 'png' : 'jpg';
  const filename = `ai-video-studio-${slug}-${resTag}.${ext}`;

  try {
    const response = await fetch(sourceUrl);
    const blob = await response.blob();
    if (ext === 'png' && blob.type !== 'image/png') {
      const bitmap = await createImageBitmap(blob);
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(bitmap, 0, 0);
        triggerAnchorDownload(canvas.toDataURL('image/png'), filename);
        return {filename, usedStillFallback};
      }
    }
    const objectUrl = URL.createObjectURL(blob);
    triggerAnchorDownload(objectUrl, filename);
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
    return {filename, usedStillFallback};
  } catch {
    triggerAnchorDownload(sourceUrl, filename);
    return {filename, usedStillFallback};
  }
}

export async function downloadUrlAsFile(url: string, nameSlug: string): Promise<string> {
  const filename = `ai-video-studio-${nameSlug.replace(/[^a-z0-9-]+/gi, '-').toLowerCase()}.jpg`;
  try {
    const res = await fetch(url);
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    triggerAnchorDownload(objectUrl, filename);
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
  } catch {
    triggerAnchorDownload(url, filename);
  }
  return filename;
}

export function exportWorkflowJson(payload: Record<string, unknown>, baseName: string): string {
  const slug = baseName.replace(/[^a-z0-9-]+/gi, '-').toLowerCase();
  const filename = `ai-video-studio-workflow-${slug}.json`;
  const blob = new Blob([JSON.stringify(payload, null, 2)], {type: 'application/json'});
  const url = URL.createObjectURL(blob);
  triggerAnchorDownload(url, filename);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return filename;
}

export function compileCinemaPrompt(params: {
  mode: InputMode;
  prompt: string;
  model: string;
  aspectRatio: string;
  resolution: string;
  duration?: string;
  audioOn?: boolean;
  filmSetup: FilmSetupState;
  camera: CameraConfigState;
  colorPalette: ColorPalettePreset | null;
  lighting: LightingPreset | null;
  activeElements: StudioElement[];
}): string {
  const segments: string[] = [];
  const basePrompt = params.prompt.trim();

  if (basePrompt) {
    segments.push(basePrompt);
  } else {
    segments.push(
      params.mode === InputMode.Video
        ? 'Cinematic wide establishing shot in moody overcast light'
        : 'Editorial matte studio still photograph with crisp natural contrast',
    );
  }

  if (params.activeElements.length > 0) {
    const elSummary = params.activeElements
      .map((el) => {
        if (el.traits) {
          return `@${el.tag} (${el.traits.emotion}, ${el.traits.hair}, ${el.traits.build}, ${el.traits.outfit})`;
        }
        return `@${el.tag}`;
      })
      .join('; ');
    segments.push(`[Refs: ${elSummary}]`);
  }

  if (params.mode === InputMode.Video) {
    const filmBits = [
      params.filmSetup.genre !== 'General' ? `genre:${params.filmSetup.genre}` : '',
      params.filmSetup.era !== 'Auto' ? `era:${params.filmSetup.era}` : '',
      params.filmSetup.tempo !== 'Auto' ? `tempo:${params.filmSetup.tempo}` : '',
    ].filter(Boolean);
    if (filmBits.length > 0) segments.push(`[Film: ${filmBits.join(', ')}]`);
  }

  const camBits = [
    params.camera.camera !== 'Auto' ? params.camera.camera : '',
    params.camera.lens !== 'Auto' ? `${params.camera.lens} lens` : '',
    params.camera.aperture !== 'Auto' ? params.camera.aperture : '',
  ].filter(Boolean);
  if (camBits.length > 0) segments.push(`[Camera: ${camBits.join(', ')}]`);

  if (params.mode === InputMode.Video && params.camera.movements.length > 0) {
    segments.push(`[Move: ${params.camera.movements.map((m) => `#${m.replace(/\s+/g, '')}`).join(' ')}]`);
  }

  if (params.mode === InputMode.Video && params.colorPalette) {
    segments.push(`[Grade: ${params.colorPalette.name} palette]`);
  }

  if (params.mode === InputMode.Video && params.lighting && params.lighting.id !== 'auto') {
    segments.push(`[Light: ${params.lighting.name}]`);
  }

  const outputBits = [
    `model:${params.model}`,
    `ar:${params.aspectRatio}`,
    `res:${params.resolution}`,
    params.mode === InputMode.Video && params.duration ? `dur:${params.duration}` : '',
    params.mode === InputMode.Video ? `audio:${params.audioOn ? 'on' : 'off'}` : '',
  ].filter(Boolean);

  segments.push(`{${outputBits.join(' | ')}}`);
  return segments.join(' · ');
}
