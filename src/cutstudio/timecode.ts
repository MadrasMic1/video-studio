import {DEFAULT_FPS} from './types';

export function framesToTimecode(frame: number, fps = DEFAULT_FPS): string {
  const safe = Math.max(0, Math.round(frame));
  const f = safe % fps;
  const totalSeconds = Math.floor(safe / fps);
  const s = totalSeconds % 60;
  const totalMinutes = Math.floor(totalSeconds / 60);
  const m = totalMinutes % 60;
  const h = Math.floor(totalMinutes / 60);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(h)}:${pad(m)}:${pad(s)}:${pad(f)}`;
}

export function timecodeToFrames(tc: string, fps = DEFAULT_FPS): number | null {
  const parts = tc.trim().split(':').map((p) => Number(p));
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return null;
  if (parts.length === 4) {
    const [h, m, s, f] = parts;
    return Math.round(((h * 60 + m) * 60 + s) * fps + f);
  }
  if (parts.length === 3) {
    const [m, s, f] = parts;
    return Math.round((m * 60 + s) * fps + f);
  }
  if (parts.length === 2) {
    const [s, f] = parts;
    return Math.round(s * fps + f);
  }
  if (parts.length === 1) {
    return Math.round(parts[0]);
  }
  return null;
}

export function framesToSeconds(frame: number, fps = DEFAULT_FPS): number {
  return frame / fps;
}

export function secondsToFrames(seconds: number, fps = DEFAULT_FPS): number {
  return Math.max(0, Math.round(seconds * fps));
}

export function dbToGain(db: number): number {
  if (db <= -47.5) return 0;
  return Math.pow(10, db / 20);
}

export function gainToDb(gain: number): number {
  if (gain <= 0.004) return -48;
  return Math.max(-48, Math.min(12, 20 * Math.log10(gain)));
}

export function formatDb(db: number): string {
  if (db <= -47.5) return '-∞ dB';
  return `${db >= 0 ? '+' : ''}${db.toFixed(1)} dB`;
}

export function formatBytes(bytes: number): string {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function makeId(prefix = 'cs'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}
