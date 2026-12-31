import {
  CameraConfigState,
  FilmSetupState,
  HardwareModelsResponse,
  JobProgressEvent,
} from '../types/studio';

const RAW_BASE_URL =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim() ||
  'http://127.0.0.1:8000';

export const API_BASE_URL = RAW_BASE_URL.replace(/\/+$/, '');

function toWsBaseUrl(httpBase: string): string {
  if (httpBase.startsWith('https://')) {
    return `wss://${httpBase.slice('https://'.length)}`;
  }
  if (httpBase.startsWith('http://')) {
    return `ws://${httpBase.slice('http://'.length)}`;
  }
  return httpBase;
}

async function requestJson<T>(
  path: string,
  init: RequestInit = {},
  timeoutMs = 15000,
): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      signal: controller.signal,
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`API ${res.status}: ${text || res.statusText}`);
    }
    return (await res.json()) as T;
  } finally {
    window.clearTimeout(timer);
  }
}

/* ==================== SYSTEM & SETUP ==================== */

export function getHealth(): Promise<{status: string}> {
  return requestJson('/api/system/health', {}, 4000);
}

export function fetchHardwareAndModels(
  timeoutMs = 2500,
): Promise<HardwareModelsResponse> {
  return requestJson<HardwareModelsResponse>(
    '/api/system/hardware-and-models',
    {},
    timeoutMs,
  );
}

export function getJobStatus(jobId: string): Promise<JobProgressEvent> {
  return requestJson(`/api/system/jobs/${encodeURIComponent(jobId)}`);
}

export function checkSetupDependencies(): Promise<Record<string, unknown>> {
  return requestJson('/api/setup/dependencies');
}

export function startModelDownloads(modelIds: string[]): Promise<{
  job_id?: string;
  queued: string[];
}> {
  return requestJson('/api/setup/download', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({model_ids: modelIds}),
  });
}

/* ==================== BASIC ==================== */

export function uploadBasicAsset(file: File): Promise<{
  filename: string;
  url: string;
  kind: 'image' | 'audio';
  size: number;
}> {
  const form = new FormData();
  form.append('file', file);
  return requestJson('/api/basic/upload', {method: 'POST', body: form});
}

export function submitBasicGenerate(payload: {
  mode: 'image' | 'video';
  model: string;
  prompt: string;
  aspect_ratio: string;
  duration?: number;
  quality: string;
  format: string;
  uploaded_file?: string | null;
}): Promise<{job_id: string; status: string}> {
  return requestJson('/api/basic/generate', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(payload),
  });
}

export function submitBasicUpscale(payload: {
  mode: 'image' | 'video';
  target_quality: string;
  source_file?: string | null;
}): Promise<{job_id: string; status: string}> {
  return requestJson('/api/basic/upscale', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(payload),
  });
}

export function getBasicDownloadUrl(jobId: string): string {
  return `${API_BASE_URL}/api/basic/download/${encodeURIComponent(jobId)}`;
}

/* ==================== PRO ==================== */

export interface ProCompilePayload {
  mode: 'image' | 'video';
  model: string;
  prompt: string;
  aspect_ratio: string;
  resolution: string;
  duration?: string;
  audio_on?: boolean;
  batch_count?: number;
  element_ids?: string[];
  film_setup: FilmSetupState;
  camera: CameraConfigState;
  color_palette_id?: string | null;
  lighting_id?: string | null;
  project_id?: string | null;
}

export function compileProPrompt(payload: ProCompilePayload): Promise<{
  compiled_prompt: string;
  config: Record<string, unknown>;
}> {
  return requestJson('/api/pro/compile', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(payload),
  });
}

export function submitProGenerate(payload: ProCompilePayload): Promise<{
  job_id: string;
  status: string;
  compiled_prompt: string;
}> {
  return requestJson('/api/pro/generate', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(payload),
  });
}

export function generateCharacterSheet(payload: {
  name: string;
  category: 'characters' | 'locations' | 'props';
  model: string;
  prompt: string;
  reference_file?: string | null;
}): Promise<{job_id: string; status: string}> {
  return requestJson('/api/pro/elements/character-sheet', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(payload),
  });
}

/* ==================== EDITOR ==================== */

export function uploadEditorMedia(file: File): Promise<{
  filename: string;
  url: string;
  size: number;
}> {
  const form = new FormData();
  form.append('file', file);
  return requestJson('/api/editor/upload', {method: 'POST', body: form});
}

export function saveEditorTimeline(timeline: unknown[]): Promise<{saved: number}> {
  return requestJson('/api/editor/timeline', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({timeline}),
  });
}

export function trimEditorClip(payload: {
  input_file: string;
  trim_start: number;
  trim_end: number;
  speed?: number;
  volume?: number;
}): Promise<{job_id: string; status: string}> {
  return requestJson('/api/editor/trim', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(payload),
  });
}

export function mergeEditorClips(payload: {
  input_files: string[];
  transition?: string;
}): Promise<{job_id: string; status: string}> {
  return requestJson('/api/editor/merge', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(payload),
  });
}

/* ==================== EXPORT ==================== */

export function estimateExportSize(payload: {
  duration_seconds: number;
  bitrate_mbps: number;
  format: string;
  resolution: string;
}): Promise<{estimated_mb: number}> {
  return requestJson('/api/export/estimate', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(payload),
  });
}

export function submitExportRender(payload: {
  file_name: string;
  platform: string;
  aspect_ratio: string;
  format: string;
  resolution: string;
  bitrate_mbps: number;
  clips: unknown[];
}): Promise<{job_id: string; status: string}> {
  return requestJson('/api/export/render', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(payload),
  });
}

export function getExportStreamUrl(jobId: string): string {
  return `${API_BASE_URL}/api/export/stream/${encodeURIComponent(jobId)}`;
}

/* ==================== WEBSOCKET PROGRESS ==================== */

export function subscribeJobProgress(
  jobId: string,
  handlers: {
    onEvent: (event: JobProgressEvent) => void;
    onError?: () => void;
    onClose?: () => void;
  },
): () => void {
  const wsUrl = `${toWsBaseUrl(API_BASE_URL)}/ws/jobs/${encodeURIComponent(jobId)}`;
  let socket: WebSocket | null = null;

  try {
    socket = new WebSocket(wsUrl);
    socket.onmessage = (msg) => {
      try {
        const parsed = JSON.parse(String(msg.data)) as JobProgressEvent;
        handlers.onEvent(parsed);
      } catch {
        // Ignore malformed event payloads
      }
    };
    socket.onerror = () => handlers.onError?.();
    socket.onclose = () => handlers.onClose?.();
  } catch {
    handlers.onError?.();
  }

  return () => {
    if (socket && socket.readyState <= WebSocket.OPEN) {
      socket.close();
    }
  };
}
