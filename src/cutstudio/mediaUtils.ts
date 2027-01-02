import {makeId, secondsToFrames} from './timecode';
import {
  DEFAULT_COMPOSITE,
  DEFAULT_CROP,
  DEFAULT_FPS,
  DEFAULT_HEIGHT,
  DEFAULT_TRANSFORM,
  DEFAULT_WIDTH,
  Clip,
  MediaItem,
  MediaKind,
  Track,
  Transition,
} from './types';

function computePeaks(channelData: Float32Array, bins = 200): number[] {
  const step = Math.max(1, Math.floor(channelData.length / bins));
  const peaks: number[] = [];
  for (let i = 0; i < bins; i++) {
    let max = 0;
    const start = i * step;
    const end = Math.min(channelData.length, start + step);
    for (let j = start; j < end; j++) {
      const abs = Math.abs(channelData[j]);
      if (abs > max) max = abs;
    }
    peaks.push(Math.min(1, max));
  }
  return peaks;
}

export async function extractAudioWaveform(url: string, bins = 200): Promise<number[] | undefined> {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
    if (!AudioCtx) return undefined;
    const response = await fetch(url);
    const buffer = await response.arrayBuffer();
    const ctx = new AudioCtx();
    try {
      const audioBuffer = await ctx.decodeAudioData(buffer.slice(0));
      const data = audioBuffer.getChannelData(0);
      return computePeaks(data, bins);
    } finally {
      ctx.close().catch(() => {});
    }
  } catch {
    return undefined;
  }
}

export async function extractVideoThumbnails(
  url: string,
  durationSec: number,
  count = 6,
): Promise<string[]> {
  return new Promise((resolve) => {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.crossOrigin = 'anonymous';
    video.preload = 'auto';
    video.src = url;

    const canvas = document.createElement('canvas');
    const thumbW = 160;
    const thumbH = 90;
    canvas.width = thumbW;
    canvas.height = thumbH;
    const ctx = canvas.getContext('2d');

    const thumbs: string[] = [];
    let resolved = false;
    const finish = () => {
      if (resolved) return;
      resolved = true;
      video.src = '';
      resolve(thumbs);
    };

    const timeout = window.setTimeout(finish, 5000);

    video.onloadedmetadata = async () => {
      const safeDur = Math.max(0.2, durationSec || video.duration || 1);
      for (let i = 0; i < count; i++) {
        const targetTime = Math.min(safeDur - 0.05, (safeDur * (i + 0.5)) / count);
        await new Promise<void>((resSeek) => {
          const onSeeked = () => {
            video.removeEventListener('seeked', onSeeked);
            if (ctx) {
              ctx.fillStyle = '#000';
              ctx.fillRect(0, 0, thumbW, thumbH);
              const vw = video.videoWidth || thumbW;
              const vh = video.videoHeight || thumbH;
              const scale = Math.max(thumbW / vw, thumbH / vh);
              const dw = vw * scale;
              const dh = vh * scale;
              ctx.drawImage(video, (thumbW - dw) / 2, (thumbH - dh) / 2, dw, dh);
              try {
                thumbs.push(canvas.toDataURL('image/jpeg', 0.62));
              } catch {
                // ignore tainted canvas
              }
            }
            resSeek();
          };
          video.addEventListener('seeked', onSeeked);
          try {
            video.currentTime = Math.max(0, targetTime);
          } catch {
            resSeek();
          }
          window.setTimeout(resSeek, 700);
        });
      }
      window.clearTimeout(timeout);
      finish();
    };

    video.onerror = () => {
      window.clearTimeout(timeout);
      finish();
    };
  });
}

export async function inspectImportedFile(file: File, binId: string): Promise<MediaItem> {
  const url = URL.createObjectURL(file);
  const type = file.type || '';
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  let kind: MediaKind = 'video';
  if (type.startsWith('audio/') || ['mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac'].includes(ext)) {
    kind = 'audio';
  } else if (type.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'].includes(ext)) {
    kind = 'image';
  }

  let width = DEFAULT_WIDTH;
  let height = DEFAULT_HEIGHT;
  let durationSec = 5;
  let thumbnails: string[] = [];
  let waveform: number[] | undefined;
  let hasAudio = kind === 'audio';

  if (kind === 'video') {
    const meta = await new Promise<{width: number; height: number; duration: number}>((resolve) => {
      const video = document.createElement('video');
      video.preload = 'metadata';
      video.muted = true;
      video.src = url;
      const done = (w: number, h: number, d: number) => {
        video.src = '';
        resolve({width: w || DEFAULT_WIDTH, height: h || DEFAULT_HEIGHT, duration: d || 6});
      };
      const timer = window.setTimeout(() => done(DEFAULT_WIDTH, DEFAULT_HEIGHT, 6), 3000);
      video.onloadedmetadata = () => {
        window.clearTimeout(timer);
        done(video.videoWidth, video.videoHeight, video.duration);
      };
      video.onerror = () => {
        window.clearTimeout(timer);
        done(DEFAULT_WIDTH, DEFAULT_HEIGHT, 6);
      };
    });
    width = meta.width;
    height = meta.height;
    durationSec = Math.max(0.5, Number.isFinite(meta.duration) ? meta.duration : 6);
    hasAudio = true;
    const [th, wf] = await Promise.all([
      extractVideoThumbnails(url, durationSec, 6),
      extractAudioWaveform(url, 180),
    ]);
    thumbnails = th;
    waveform = wf;
  } else if (kind === 'audio') {
    const dur = await new Promise<number>((resolve) => {
      const audio = document.createElement('audio');
      audio.preload = 'metadata';
      audio.src = url;
      const timer = window.setTimeout(() => resolve(6), 3000);
      audio.onloadedmetadata = () => {
        window.clearTimeout(timer);
        resolve(Number.isFinite(audio.duration) ? audio.duration : 6);
      };
      audio.onerror = () => {
        window.clearTimeout(timer);
        resolve(6);
      };
    });
    durationSec = Math.max(0.5, dur);
    width = 0;
    height = 0;
    waveform = await extractAudioWaveform(url, 220);
  } else if (kind === 'image') {
    const dims = await new Promise<{width: number; height: number}>((resolve) => {
      const img = new Image();
      img.onload = () => resolve({width: img.naturalWidth, height: img.naturalHeight});
      img.onerror = () => resolve({width: DEFAULT_WIDTH, height: DEFAULT_HEIGHT});
      img.src = url;
    });
    width = dims.width;
    height = dims.height;
    durationSec = 5;
    thumbnails = [url];
  }

  return {
    id: makeId('media'),
    name: file.name,
    kind,
    binId,
    url,
    durationFrames: Math.max(12, secondsToFrames(durationSec, DEFAULT_FPS)),
    width,
    height,
    fps: DEFAULT_FPS,
    mimeType: type || (kind === 'video' ? 'video/mp4' : kind === 'audio' ? 'audio/wav' : 'image/png'),
    fileSize: file.size,
    hasAudio,
    thumbnails,
    waveform,
    createdAt: Date.now(),
  };
}

function encodeWavBlob(samples: Float32Array, sampleRate: number): Blob {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, samples.length * 2, true);
  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }
  return new Blob([buffer], {type: 'audio/wav'});
}

export function generateSynthesizedTone(
  kind: 'pad' | 'pulse' | 'whoosh' | 'chime' | 'click',
  durationSec = 8,
): {url: string; waveform: number[]; durationFrames: number; size: number} {
  const sampleRate = 22050;
  const totalSamples = Math.floor(sampleRate * durationSec);
  const samples = new Float32Array(totalSamples);

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const env =
      Math.min(1, t / 0.15) * Math.min(1, (durationSec - t) / 0.25);

    if (kind === 'pad') {
      const a = Math.sin(2 * Math.PI * 220 * t);
      const b = Math.sin(2 * Math.PI * 277.18 * t);
      const c = Math.sin(2 * Math.PI * 329.63 * t);
      const lfo = 0.72 + 0.28 * Math.sin(2 * Math.PI * 0.5 * t);
      samples[i] = ((a + b * 0.8 + c * 0.6) / 3) * 0.42 * lfo * env;
    } else if (kind === 'pulse') {
      const beat = (t % 0.5) / 0.5;
      const hit = Math.exp(-beat * 8);
      const freq = 110 + (Math.floor(t * 2) % 4) * 22;
      samples[i] = Math.sin(2 * Math.PI * freq * t) * hit * 0.55 * env;
    } else if (kind === 'whoosh') {
      const sweep = Math.sin(Math.PI * (t / durationSec));
      const noise = Math.sin(i * 12.9898) * 43758.5453;
      const rand = (noise - Math.floor(noise)) * 2 - 1;
      samples[i] = rand * sweep * sweep * 0.35;
    } else if (kind === 'chime') {
      const decay = Math.exp(-t * 2.2);
      samples[i] =
        (Math.sin(2 * Math.PI * 523.25 * t) * 0.5 +
          Math.sin(2 * Math.PI * 783.99 * t) * 0.3 +
          Math.sin(2 * Math.PI * 1046.5 * t) * 0.2) *
        decay *
        0.5;
    } else {
      const decay = Math.exp(-t * 60);
      samples[i] = Math.sin(2 * Math.PI * 1400 * t) * decay * 0.5;
    }
  }

  const blob = encodeWavBlob(samples, sampleRate);
  const url = URL.createObjectURL(blob);
  const waveform = computePeaks(samples, 200);
  return {
    url,
    waveform,
    durationFrames: Math.max(12, secondsToFrames(durationSec, DEFAULT_FPS)),
    size: blob.size,
  };
}

function renderDemoSlateDataUrl(
  label: string,
  subtitle: string,
  bgHex: string,
  accentHex: string,
  pattern: 'bars' | 'grid' | 'stripes',
): string {
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 720;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 1280, 720);

  if (pattern === 'bars') {
    const colors = ['#4A7BA6', '#3F8F5F', '#B08A5B', '#E64B3D', '#7A5B9B', '#3B8A8C'];
    colors.forEach((c, idx) => {
      ctx.fillStyle = c;
      ctx.globalAlpha = 0.28;
      ctx.fillRect(idx * (1280 / 6), 0, 1280 / 6, 720);
    });
    ctx.globalAlpha = 1;
  } else if (pattern === 'grid') {
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 2;
    for (let x = 0; x <= 1280; x += 80) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 720);
      ctx.stroke();
    }
    for (let y = 0; y <= 720; y += 80) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(1280, y);
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = accentHex;
    ctx.globalAlpha = 0.16;
    for (let i = -720; i < 1600; i += 120) {
      ctx.beginPath();
      ctx.moveTo(i, 720);
      ctx.lineTo(i + 60, 720);
      ctx.lineTo(i + 380, 0);
      ctx.lineTo(i + 320, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // Safe action frame guides
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 2;
  ctx.strokeRect(64, 48, 1152, 624);

  // Corner accent
  ctx.fillStyle = accentHex;
  ctx.fillRect(64, 48, 88, 10);

  // Center crosshair
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.beginPath();
  ctx.moveTo(640 - 24, 360);
  ctx.lineTo(640 + 24, 360);
  ctx.moveTo(640, 360 - 24);
  ctx.lineTo(640, 360 + 24);
  ctx.stroke();

  // Slate typography
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 72px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 640, 330);

  ctx.fillStyle = '#C8C8CC';
  ctx.font = '500 28px ui-monospace, SFMono-Regular, monospace';
  ctx.fillText(subtitle, 640, 412);

  return canvas.toDataURL('image/png');
}

export function buildDemoProject(tracks: Track[]): {
  mediaItems: MediaItem[];
  clips: Clip[];
  transitions: Transition[];
} {
  const v1 = tracks.find((t) => t.kind === 'video' && t.order === 0) ?? tracks.find((t) => t.kind === 'video')!;
  const v2 = tracks.find((t) => t.kind === 'video' && t.order === 1) ?? v1;
  const a1 = tracks.find((t) => t.kind === 'audio' && t.order === 0) ?? tracks.find((t) => t.kind === 'audio')!;

  const slateA = renderDemoSlateDataUrl('SCENE 01', 'WIDE ESTABLISHING · 24 FPS', '#1E3142', '#4A7BA6', 'grid');
  const slateB = renderDemoSlateDataUrl('SCENE 02', 'MEDIUM COVERAGE · 24 FPS', '#2C3D2F', '#3F8F5F', 'stripes');
  const slateC = renderDemoSlateDataUrl('SCENE 03', 'CLOSING SHOT · 24 FPS', '#3B2D24', '#B08A5B', 'bars');
  const tone = generateSynthesizedTone('pad', 12);

  const mA: MediaItem = {
    id: makeId('media'),
    name: 'Scene_01_Establishing.png',
    kind: 'image',
    binId: 'bin-master',
    url: slateA,
    durationFrames: 144, // 6s
    width: 1280,
    height: 720,
    fps: DEFAULT_FPS,
    mimeType: 'image/png',
    fileSize: 94200,
    hasAudio: false,
    thumbnails: [slateA],
    createdAt: Date.now(),
    isDemo: true,
  };
  const mB: MediaItem = {
    id: makeId('media'),
    name: 'Scene_02_Coverage.png',
    kind: 'image',
    binId: 'bin-master',
    url: slateB,
    durationFrames: 144,
    width: 1280,
    height: 720,
    fps: DEFAULT_FPS,
    mimeType: 'image/png',
    fileSize: 102400,
    hasAudio: false,
    thumbnails: [slateB],
    createdAt: Date.now() + 1,
    isDemo: true,
  };
  const mC: MediaItem = {
    id: makeId('media'),
    name: 'Scene_03_Closing.png',
    kind: 'image',
    binId: 'bin-master',
    url: slateC,
    durationFrames: 120,
    width: 1280,
    height: 720,
    fps: DEFAULT_FPS,
    mimeType: 'image/png',
    fileSize: 98300,
    hasAudio: false,
    thumbnails: [slateC],
    createdAt: Date.now() + 2,
    isDemo: true,
  };
  const mAudio: MediaItem = {
    id: makeId('media'),
    name: 'Ambient_Chord_Tone.wav',
    kind: 'audio',
    binId: 'bin-master',
    url: tone.url,
    durationFrames: tone.durationFrames,
    width: 0,
    height: 0,
    fps: DEFAULT_FPS,
    mimeType: 'audio/wav',
    fileSize: tone.size,
    hasAudio: true,
    thumbnails: [],
    waveform: tone.waveform,
    createdAt: Date.now() + 3,
    isDemo: true,
  };

  const clipA: Clip = {
    id: makeId('clip'),
    name: 'Scene 01 - Establishing',
    mediaId: mA.id,
    trackId: v1.id,
    startFrame: 0,
    durationFrames: 96, // 4s
    sourceInFrame: 0,
    speed: 1,
    linkedGroupId: null,
    enabled: true,
    transform: {...DEFAULT_TRANSFORM},
    crop: {...DEFAULT_CROP},
    composite: {...DEFAULT_COMPOSITE},
    volume: 0,
    pan: 0,
    fadeIn: 12,
    fadeOut: 0,
    effects: [],
    kind: 'image',
  };
  const clipB: Clip = {
    id: makeId('clip'),
    name: 'Scene 02 - Coverage',
    mediaId: mB.id,
    trackId: v1.id,
    startFrame: 96,
    durationFrames: 96, // 4s
    sourceInFrame: 0,
    speed: 1,
    linkedGroupId: null,
    enabled: true,
    transform: {...DEFAULT_TRANSFORM},
    crop: {...DEFAULT_CROP},
    composite: {...DEFAULT_COMPOSITE},
    volume: 0,
    pan: 0,
    fadeIn: 0,
    fadeOut: 0,
    effects: [],
    kind: 'image',
  };
  const clipC: Clip = {
    id: makeId('clip'),
    name: 'Scene 03 - Closing',
    mediaId: mC.id,
    trackId: v1.id,
    startFrame: 192,
    durationFrames: 96, // 4s
    sourceInFrame: 0,
    speed: 1,
    linkedGroupId: null,
    enabled: true,
    transform: {...DEFAULT_TRANSFORM},
    crop: {...DEFAULT_CROP},
    composite: {...DEFAULT_COMPOSITE},
    volume: 0,
    pan: 0,
    fadeIn: 0,
    fadeOut: 18,
    effects: [],
    kind: 'image',
  };
  const titleClip: Clip = {
    id: makeId('clip'),
    name: 'Opening Title',
    mediaId: 'title-text',
    trackId: v2.id,
    startFrame: 12,
    durationFrames: 72,
    sourceInFrame: 0,
    speed: 1,
    linkedGroupId: null,
    enabled: true,
    transform: {...DEFAULT_TRANSFORM},
    crop: {...DEFAULT_CROP},
    composite: {...DEFAULT_COMPOSITE},
    volume: 0,
    pan: 0,
    fadeIn: 12,
    fadeOut: 12,
    effects: [],
    kind: 'title',
    titleConfig: {
      text: 'CUTSTUDIO DEMO',
      subtitle: 'Browser-Native Timeline Editor',
      variant: 'lower-third',
      fontFamily: 'Inter, system-ui, sans-serif',
      fontSize: 42,
      color: '#FFFFFF',
      backgroundColor: '#E64B3D',
      align: 'left',
      posX: 0,
      posY: 0.28,
    },
  };
  const audioClip: Clip = {
    id: makeId('clip'),
    name: 'Ambient Chord Tone',
    mediaId: mAudio.id,
    trackId: a1.id,
    startFrame: 0,
    durationFrames: 288, // 12s
    sourceInFrame: 0,
    speed: 1,
    linkedGroupId: null,
    enabled: true,
    transform: {...DEFAULT_TRANSFORM},
    crop: {...DEFAULT_CROP},
    composite: {...DEFAULT_COMPOSITE},
    volume: -6,
    pan: 0,
    fadeIn: 24,
    fadeOut: 36,
    effects: [],
    kind: 'audio',
  };

  const dissolve: Transition = {
    id: makeId('tr'),
    trackId: v1.id,
    type: 'cross-dissolve',
    cutFrame: 96,
    durationFrames: 24,
    fromClipId: clipA.id,
    toClipId: clipB.id,
  };

  return {
    mediaItems: [mA, mB, mC, mAudio],
    clips: [clipA, clipB, clipC, titleClip, audioClip],
    transitions: [dissolve],
  };
}

export function createSoundLibraryItems(): {
  id: string;
  name: string;
  category: string;
  durationSec: number;
  kind: 'pad' | 'pulse' | 'whoosh' | 'chime' | 'click';
}[] {
  return [
    {id: 'sfx-pad', name: 'Warm Ambient Pad', category: 'Atmosphere', durationSec: 8, kind: 'pad'},
    {id: 'sfx-pulse', name: 'Low Rhythm Pulse', category: 'Rhythm', durationSec: 6, kind: 'pulse'},
    {id: 'sfx-whoosh', name: 'Transition Whoosh', category: 'SFX', durationSec: 1.5, kind: 'whoosh'},
    {id: 'sfx-chime', name: 'Bright Title Chime', category: 'UI & Hits', durationSec: 2.5, kind: 'chime'},
    {id: 'sfx-click', name: 'Crisp Shutter Click', category: 'UI & Hits', durationSec: 0.3, kind: 'click'},
  ];
}
