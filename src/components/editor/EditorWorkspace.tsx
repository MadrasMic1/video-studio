import {CutStudioApp} from '../../cutstudio/CutStudioApp';
import {EditorClip, EditorFilterPreset} from '../../types/studio';

interface EditorWorkspaceProps {
  mediaBin: EditorClip[];
  timeline: EditorClip[];
  onTimelineChange: (next: EditorClip[]) => void;
  onAddMediaClip: (clip: EditorClip) => void;
  onSendToExport: () => void;
  onNotify: (title: string, description?: string) => void;
}

const FILTER_PRESETS: {id: EditorFilterPreset; label: string; css: string}[] = [
  {id: 'normal', label: 'Normal', css: ''},
  {id: 'matte', label: 'Matte', css: 'contrast(0.92) saturate(0.84) brightness(1.03)'},
  {id: 'noir', label: 'Noir B&W', css: 'grayscale(1) contrast(1.28)'},
  {id: 'warm', label: 'Warm Film', css: 'sepia(0.28) saturate(1.18) contrast(1.05)'},
  {id: 'cool', label: 'Cool Steel', css: 'saturate(0.75) hue-rotate(12deg) contrast(1.08)'},
];

// Preserved exports used by ExportWorkspace.tsx
export function getClipEffectiveDuration(clip: EditorClip): number {
  const raw = Math.max(0.4, clip.trimEnd - clip.trimStart);
  return Math.max(0.4, Number((raw / clip.speed).toFixed(2)));
}

export function buildClipCssFilter(clip: EditorClip): string {
  const preset = FILTER_PRESETS.find((f) => f.id === clip.filter)?.css ?? '';
  const base = `brightness(${clip.brightness}%) contrast(${clip.contrast}%) saturate(${clip.saturation}%)`;
  return preset ? `${base} ${preset}` : base;
}

export function EditorWorkspace({mediaBin, onNotify}: EditorWorkspaceProps) {
  return <CutStudioApp studioMediaBin={mediaBin} onNotify={onNotify} />;
}
