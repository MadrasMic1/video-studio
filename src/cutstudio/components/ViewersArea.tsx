import {
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Repeat,
  SkipBack,
  SkipForward,
  Square,
  StepBack,
} from 'lucide-react';
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {getSourceFrameAtTimelineFrame} from '../operations';
import {
  getMaxTimelineFrame,
  getPlayheadFrame,
  setPlayheadFrameImmediate,
  subscribePlayhead,
  useCutStudioStore,
} from '../store';
import {framesToSeconds, framesToTimecode} from '../timecode';
import {
  Clip,
  DEFAULT_HEIGHT,
  DEFAULT_WIDTH,
  MediaItem,
  Transition,
} from '../types';

function buildCanvasFilter(clip: Clip): string {
  const parts: string[] = [];
  for (const fx of clip.effects) {
    if (!fx.enabled) continue;
    if (fx.type === 'blur') {
      const px = Number(fx.params.amount ?? 0);
      if (px > 0) parts.push(`blur(${px}px)`);
    } else if (fx.type === 'brightness-contrast') {
      const b = 100 + Number(fx.params.brightness ?? 0);
      const c = 100 + Number(fx.params.contrast ?? 0);
      parts.push(`brightness(${Math.max(0, b)}%) contrast(${Math.max(0, c)}%)`);
    } else if (fx.type === 'saturation') {
      const s = 100 + Number(fx.params.amount ?? 0);
      parts.push(`saturate(${Math.max(0, s)}%)`);
    } else if (fx.type === 'black-and-white') {
      const g = Number(fx.params.intensity ?? 100);
      parts.push(`grayscale(${Math.max(0, Math.min(100, g))}%)`);
    }
  }
  return parts.length > 0 ? parts.join(' ') : 'none';
}

function blendModeToComposite(mode: string): GlobalCompositeOperation {
  switch (mode) {
    case 'multiply':
      return 'multiply';
    case 'screen':
      return 'screen';
    case 'overlay':
      return 'overlay';
    case 'darken':
      return 'darken';
    case 'lighten':
      return 'lighten';
    case 'color-dodge':
      return 'color-dodge';
    case 'color-burn':
      return 'color-burn';
    default:
      return 'source-over';
  }
}

export function ViewersArea() {
  const {
    singleViewerMode,
    toggleSingleViewerMode,
    sourceMediaId,
    sourceInFrame,
    sourceOutFrame,
    sourcePlayheadFrame,
    sourceZoom,
    timelineZoom,
    setSourcePlayhead,
    setSourceIn,
    setSourceOut,
    setSourceZoom,
    setTimelineZoom,
    mediaItems,
    tracks,
    clips,
    transitions,
    selectedClipIds,
    isPlaying,
    playbackRate,
    loopPlayback,
    setIsPlaying,
    toggleLoop,
    beginTransaction,
    commitTransaction,
    updateClip,
    placeMediaOnTimeline,
    fps,
    projectName,
  } = useCutStudioStore();

  const mediaById = useMemo(() => {
    const map: Record<string, MediaItem> = {};
    for (const m of mediaItems) map[m.id] = m;
    return map;
  }, [mediaItems]);

  const sourceMedia = sourceMediaId ? mediaById[sourceMediaId] ?? null : null;
  const sourceVideoRef = useRef<HTMLVideoElement | null>(null);
  const [sourcePlaying, setSourcePlaying] = useState(false);

  // Source viewer mini playback loop
  useEffect(() => {
    if (!sourcePlaying || !sourceMedia) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      const st = useCutStudioStore.getState();
      const next = st.sourcePlayheadFrame + Math.round(dt * st.fps);
      if (next >= sourceMedia.durationFrames) {
        st.setSourcePlayhead(0);
        setSourcePlaying(false);
        return;
      }
      st.setSourcePlayhead(next);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [sourcePlaying, sourceMedia]);

  useEffect(() => {
    const v = sourceVideoRef.current;
    if (!v || !sourceMedia || sourceMedia.kind !== 'video') return;
    const targetSec = framesToSeconds(sourcePlayheadFrame, fps);
    if (Math.abs(v.currentTime - targetSec) > 0.08) {
      try {
        v.currentTime = targetSec;
      } catch {
        // ignore seek before ready
      }
    }
  }, [sourcePlayheadFrame, sourceMedia, fps]);

  // --- Timeline Canvas Compositor ---
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mediaElsRef = useRef<Map<string, HTMLVideoElement | HTMLImageElement>>(new Map());
  const [tlFrameState, setTlFrameState] = useState<number>(getPlayheadFrame());

  // Keep lightweight image & video elements cached for compositing
  useEffect(() => {
    const cache = mediaElsRef.current;
    for (const item of mediaItems) {
      if (cache.has(item.id)) continue;
      if (item.kind === 'image') {
        const img = new Image();
        img.src = item.url;
        img.onload = () => drawCompositeFrame(getPlayheadFrame());
        cache.set(item.id, img);
      } else if (item.kind === 'video') {
        const vid = document.createElement('video');
        vid.src = item.url;
        vid.muted = true;
        vid.playsInline = true;
        vid.preload = 'auto';
        vid.onloadeddata = () => drawCompositeFrame(getPlayheadFrame());
        vid.onseeked = () => drawCompositeFrame(getPlayheadFrame());
        cache.set(item.id, vid);
      }
    }
    // Cleanup removed media
    const ids = new Set(mediaItems.map((m) => m.id));
    for (const [id, el] of cache.entries()) {
      if (!ids.has(id)) {
        if (el instanceof HTMLVideoElement) el.src = '';
        cache.delete(id);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mediaItems]);

  const drawSingleClip = useCallback(
    (
      ctx: CanvasRenderingContext2D,
      clip: Clip,
      frame: number,
      extraAlpha = 1,
      wipeClipRatio?: number,
    ) => {
      const w = DEFAULT_WIDTH;
      const h = DEFAULT_HEIGHT;
      const localFrame = frame - clip.startFrame;

      // Compute fade in/out multiplier
      let fadeAlpha = 1;
      if (clip.fadeIn > 0 && localFrame < clip.fadeIn) {
        fadeAlpha *= Math.max(0, Math.min(1, localFrame / clip.fadeIn));
      }
      if (clip.fadeOut > 0 && clip.durationFrames - localFrame < clip.fadeOut) {
        fadeAlpha *= Math.max(
          0,
          Math.min(1, (clip.durationFrames - localFrame) / clip.fadeOut),
        );
      }

      const compAlpha = clip.composite.enabled ? clip.composite.opacity / 100 : 1;
      const finalAlpha = Math.max(0, Math.min(1, compAlpha * fadeAlpha * extraAlpha));
      if (finalAlpha <= 0.002) return;

      ctx.save();
      ctx.globalAlpha = finalAlpha;
      ctx.globalCompositeOperation = clip.composite.enabled
        ? blendModeToComposite(clip.composite.blendMode)
        : 'source-over';
      ctx.filter = buildCanvasFilter(clip);

      if (wipeClipRatio !== undefined) {
        ctx.beginPath();
        ctx.rect(0, 0, w * wipeClipRatio, h);
        ctx.clip();
      }

      // Apply transform around anchor
      const tr = clip.transform;
      if (tr.enabled) {
        const ax = w / 2 + tr.anchorX * w;
        const ay = h / 2 + tr.anchorY * h;
        ctx.translate(ax + tr.posX, ay + tr.posY);
        ctx.rotate((tr.rotation * Math.PI) / 180);
        ctx.scale(
          tr.zoomX * (tr.flipX ? -1 : 1),
          tr.zoomY * (tr.flipY ? -1 : 1),
        );
        ctx.translate(-ax, -ay);
      }

      // Apply crop
      const cr = clip.crop;
      if (cr.enabled && (cr.left > 0 || cr.right > 0 || cr.top > 0 || cr.bottom > 0)) {
        const x = (cr.left / 100) * w;
        const y = (cr.top / 100) * h;
        const cw = Math.max(1, w - x - (cr.right / 100) * w);
        const ch = Math.max(1, h - y - (cr.bottom / 100) * h);
        ctx.beginPath();
        ctx.rect(x, y, cw, ch);
        ctx.clip();
      }

      if (clip.kind === 'generator' && clip.generatorConfig) {
        ctx.fillStyle = clip.generatorConfig.color || '#2E4057';
        ctx.fillRect(0, 0, w, h);
      } else if (clip.kind === 'title' && clip.titleConfig) {
        const tc = clip.titleConfig;
        const tx = w / 2 + tc.posX * w;
        const ty = h / 2 + tc.posY * h;
        if (tc.variant === 'lower-third') {
          const boxW = Math.min(620, Math.max(300, tc.text.length * tc.fontSize * 0.65 + 48));
          const boxH = tc.fontSize * 2.15;
          const bx = tc.align === 'left' ? 72 : tc.align === 'right' ? w - boxW - 72 : tx - boxW / 2;
          const by = ty - boxH / 2;
          ctx.fillStyle = 'rgba(20, 20, 26, 0.82)';
          ctx.fillRect(bx, by, boxW, boxH);
          ctx.fillStyle = tc.backgroundColor || '#E64B3D';
          ctx.fillRect(bx, by, 8, boxH);
          ctx.textAlign = 'left';
          ctx.textBaseline = 'top';
          ctx.fillStyle = tc.color || '#FFFFFF';
          ctx.font = `700 ${tc.fontSize}px ${tc.fontFamily}`;
          ctx.fillText(tc.text, bx + 24, by + 12);
          if (tc.subtitle) {
            ctx.fillStyle = '#D0D0D8';
            ctx.font = `400 ${Math.round(tc.fontSize * 0.52)}px ${tc.fontFamily}`;
            ctx.fillText(tc.subtitle, bx + 24, by + tc.fontSize + 18);
          }
        } else {
          ctx.textAlign = tc.align;
          ctx.textBaseline = 'middle';
          ctx.font = `700 ${tc.fontSize}px ${tc.fontFamily}`;
          const drawX = tc.align === 'left' ? 80 : tc.align === 'right' ? w - 80 : tx;
          if (tc.backgroundColor && tc.backgroundColor !== 'transparent') {
            const metrics = ctx.measureText(tc.text);
            const padX = 24;
            const padY = 12;
            const rx =
              tc.align === 'left'
                ? drawX - padX
                : tc.align === 'right'
                  ? drawX - metrics.width - padX
                  : drawX - metrics.width / 2 - padX;
            ctx.fillStyle = tc.backgroundColor;
            ctx.fillRect(rx, ty - tc.fontSize / 2 - padY, metrics.width + padX * 2, tc.fontSize + padY * 2);
          }
          ctx.fillStyle = tc.color || '#FFFFFF';
          ctx.fillText(tc.text, drawX, ty);
        }
      } else {
        const el = mediaElsRef.current.get(clip.mediaId);
        if (el instanceof HTMLImageElement && el.complete && el.naturalWidth > 0) {
          const scale = Math.min(w / el.naturalWidth, h / el.naturalHeight);
          const dw = el.naturalWidth * scale;
          const dh = el.naturalHeight * scale;
          ctx.drawImage(el, (w - dw) / 2, (h - dh) / 2, dw, dh);
        } else if (el instanceof HTMLVideoElement) {
          const srcFrame = getSourceFrameAtTimelineFrame(clip, frame);
          const targetSec = Math.max(0, framesToSeconds(srcFrame, fps));
          if (el.readyState >= 1) {
            if (Math.abs(el.currentTime - targetSec) > (isPlaying ? 0.14 : 0.04)) {
              try {
                el.currentTime = targetSec;
              } catch {
                // ignore
              }
            }
          }
          if (el.readyState >= 2 && el.videoWidth > 0) {
            const scale = Math.min(w / el.videoWidth, h / el.videoHeight);
            const dw = el.videoWidth * scale;
            const dh = el.videoHeight * scale;
            ctx.drawImage(el, (w - dw) / 2, (h - dh) / 2, dw, dh);
          }
        }
      }

      ctx.restore();
    },
    [fps, isPlaying],
  );

  const drawCompositeFrame = useCallback(
    (frame: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const w = DEFAULT_WIDTH;
      const h = DEFAULT_HEIGHT;
      ctx.save();
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, w, h);

      const st = useCutStudioStore.getState();
      const videoTracks = st.tracks
        .filter((t) => t.kind === 'video' && t.enabled)
        .sort((a, b) => a.order - b.order); // V1 bottom -> V2 top

      for (const track of videoTracks) {
        const trackTransitions = st.transitions.filter(
          (tr) => tr.trackId === track.id && tr.type !== 'audio-cross-fade',
        );
        const activeTransition: Transition | undefined = trackTransitions.find((tr) => {
          const half = tr.durationFrames / 2;
          return frame >= tr.cutFrame - half && frame <= tr.cutFrame + half;
        });

        if (activeTransition) {
          const half = activeTransition.durationFrames / 2;
          const progress = Math.max(
            0,
            Math.min(1, (frame - (activeTransition.cutFrame - half)) / activeTransition.durationFrames),
          );
          const fromClip = activeTransition.fromClipId
            ? st.clips.find((c) => c.id === activeTransition.fromClipId && c.enabled)
            : null;
          const toClip = activeTransition.toClipId
            ? st.clips.find((c) => c.id === activeTransition.toClipId && c.enabled)
            : null;

          if (activeTransition.type === 'cross-dissolve') {
            if (fromClip) drawSingleClip(ctx, fromClip, frame, 1 - progress);
            if (toClip) drawSingleClip(ctx, toClip, frame, progress);
          } else if (activeTransition.type === 'dip-to-color') {
            if (progress < 0.5) {
              if (fromClip) drawSingleClip(ctx, fromClip, frame, 1);
              ctx.fillStyle = activeTransition.color || '#000000';
              ctx.globalAlpha = progress * 2;
              ctx.fillRect(0, 0, w, h);
              ctx.globalAlpha = 1;
            } else {
              if (toClip) drawSingleClip(ctx, toClip, frame, 1);
              ctx.fillStyle = activeTransition.color || '#000000';
              ctx.globalAlpha = (1 - progress) * 2;
              ctx.fillRect(0, 0, w, h);
              ctx.globalAlpha = 1;
            }
          } else if (activeTransition.type === 'wipe') {
            if (fromClip) drawSingleClip(ctx, fromClip, frame, 1);
            if (toClip) drawSingleClip(ctx, toClip, frame, 1, progress);
          }
          continue;
        }

        const activeClip = st.clips.find(
          (c) =>
            c.trackId === track.id &&
            c.enabled &&
            frame >= c.startFrame &&
            frame < c.startFrame + c.durationFrames,
        );
        if (activeClip) {
          drawSingleClip(ctx, activeClip, frame, 1);
        }
      }

      // Draw on-canvas transform gizmo for selected visible video clip
      const selectedClip = st.clips.find(
        (c) =>
          st.selectedClipIds.includes(c.id) &&
          c.kind !== 'audio' &&
          frame >= c.startFrame &&
          frame < c.startFrame + c.durationFrames,
      );
      if (selectedClip && !st.isPlaying) {
        const tr = selectedClip.transform;
        const ax = w / 2 + tr.anchorX * w;
        const ay = h / 2 + tr.anchorY * h;
        ctx.save();
        ctx.translate(ax + tr.posX, ay + tr.posY);
        ctx.rotate((tr.rotation * Math.PI) / 180);
        const bw = w * tr.zoomX;
        const bh = h * tr.zoomY;
        ctx.translate(-ax, -ay);

        ctx.strokeStyle = '#E64B3D';
        ctx.lineWidth = 3;
        ctx.strokeRect(ax - bw / 2, ay - bh / 2, bw, bh);

        // Corner scale handles
        const corners = [
          [ax - bw / 2, ay - bh / 2],
          [ax + bw / 2, ay - bh / 2],
          [ax - bw / 2, ay + bh / 2],
          [ax + bw / 2, ay + bh / 2],
        ];
        ctx.fillStyle = '#FFFFFF';
        for (const [cx, cy] of corners) {
          ctx.fillRect(cx - 8, cy - 8, 16, 16);
          ctx.strokeRect(cx - 8, cy - 8, 16, 16);
        }
        // Top rotation handle
        ctx.beginPath();
        ctx.moveTo(ax, ay - bh / 2);
        ctx.lineTo(ax, ay - bh / 2 - 44);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(ax, ay - bh / 2 - 48, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();
    },
    [drawSingleClip],
  );

  useEffect(() => {
    drawCompositeFrame(getPlayheadFrame());
  }, [clips, tracks, transitions, selectedClipIds, drawCompositeFrame, isPlaying]);

  useEffect(() => {
    const unsub = subscribePlayhead((frame) => {
      setTlFrameState(frame);
      drawCompositeFrame(frame);
    });
    return unsub;
  }, [drawCompositeFrame]);

  // --- On-Canvas Drag (Move / Scale / Rotate) ---
  const gizmoDragRef = useRef<{
    mode: 'move' | 'scale' | 'rotate';
    clipId: string;
    startX: number;
    startY: number;
    startPosX: number;
    startPosY: number;
    startZoomX: number;
    startZoomY: number;
    startRot: number;
  } | null>(null);

  const selectedActiveVideoClip = clips.find(
    (c) =>
      selectedClipIds.includes(c.id) &&
      c.kind !== 'audio' &&
      tlFrameState >= c.startFrame &&
      tlFrameState < c.startFrame + c.durationFrames,
  );

  const canvasToSpace = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * DEFAULT_WIDTH,
      y: ((e.clientY - rect.top) / rect.height) * DEFAULT_HEIGHT,
    };
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!selectedActiveVideoClip || isPlaying) return;
    const pt = canvasToSpace(e);
    const tr = selectedActiveVideoClip.transform;
    const cx = DEFAULT_WIDTH / 2 + tr.posX;
    const cy = DEFAULT_HEIGHT / 2 + tr.posY;
    const hw = (DEFAULT_WIDTH * tr.zoomX) / 2;
    const hh = (DEFAULT_HEIGHT * tr.zoomY) / 2;

    let mode: 'move' | 'scale' | 'rotate' = 'move';
    const distRot = Math.hypot(pt.x - cx, pt.y - (cy - hh - 48));
    if (distRot < 32) {
      mode = 'rotate';
    } else {
      const corners = [
        [cx - hw, cy - hh],
        [cx + hw, cy - hh],
        [cx - hw, cy + hh],
        [cx + hw, cy + hh],
      ];
      if (corners.some(([x, y]) => Math.hypot(pt.x - x, pt.y - y) < 34)) {
        mode = 'scale';
      }
    }

    gizmoDragRef.current = {
      mode,
      clipId: selectedActiveVideoClip.id,
      startX: pt.x,
      startY: pt.y,
      startPosX: tr.posX,
      startPosY: tr.posY,
      startZoomX: tr.zoomX,
      startZoomY: tr.zoomY,
      startRot: tr.rotation,
    };
    beginTransaction();
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = gizmoDragRef.current;
    if (!d || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const pt = canvasToSpace(e);
    const clip = useCutStudioStore.getState().clips.find((c) => c.id === d.clipId);
    if (!clip) return;

    if (d.mode === 'move') {
      updateClip(d.clipId, {
        transform: {
          ...clip.transform,
          posX: Math.round(d.startPosX + (pt.x - d.startX)),
          posY: Math.round(d.startPosY + (pt.y - d.startY)),
        },
      });
    } else if (d.mode === 'scale') {
      const cx = DEFAULT_WIDTH / 2 + d.startPosX;
      const cy = DEFAULT_HEIGHT / 2 + d.startPosY;
      const startDist = Math.max(10, Math.hypot(d.startX - cx, d.startY - cy));
      const curDist = Math.max(10, Math.hypot(pt.x - cx, pt.y - cy));
      const factor = curDist / startDist;
      const nextZ = Math.max(0.1, Math.min(5, Number((d.startZoomX * factor).toFixed(2))));
      updateClip(d.clipId, {
        transform: {
          ...clip.transform,
          zoomX: nextZ,
          zoomY: clip.transform.zoomLinked
            ? nextZ
            : Math.max(0.1, Math.min(5, Number((d.startZoomY * factor).toFixed(2)))),
        },
      });
    } else if (d.mode === 'rotate') {
      const cx = DEFAULT_WIDTH / 2 + d.startPosX;
      const cy = DEFAULT_HEIGHT / 2 + d.startPosY;
      const a0 = Math.atan2(d.startY - cy, d.startX - cx);
      const a1 = Math.atan2(pt.y - cy, pt.x - cx);
      const deg = d.startRot + ((a1 - a0) * 180) / Math.PI;
      updateClip(d.clipId, {
        transform: {...clip.transform, rotation: Number(deg.toFixed(1))},
      });
    }
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (gizmoDragRef.current) {
      gizmoDragRef.current = null;
      commitTransaction();
    }
  };

  const maxTlFrames = Math.max(getMaxTimelineFrame(), 1);
  const srcMaxFrames = Math.max(sourceMedia?.durationFrames ?? 1, 1);

  const zoomStyle = (z: 'fit' | 0.5 | 1) =>
    z === 'fit'
      ? 'max-h-full max-w-full w-auto h-auto'
      : z === 0.5
        ? 'w-[640px] h-[360px]'
        : 'w-[1280px] h-[720px]';

  const handleSourceDragRange = (e: React.DragEvent) => {
    if (!sourceMedia) return;
    e.dataTransfer.setData(
      'application/x-cutstudio-media',
      JSON.stringify({
        mediaId: sourceMedia.id,
        sourceIn: sourceInFrame ?? 0,
        sourceOut: sourceOutFrame ?? sourceMedia.durationFrames,
      }),
    );
    e.dataTransfer.effectAllowed = 'copy';
  };

  return (
    <div className="flex min-h-0 min-w-0 flex-1 bg-[#1B1B1F] overflow-hidden">
      {/* SOURCE VIEWER */}
      {!singleViewerMode && (
        <div className="flex min-h-0 min-w-0 flex-1 flex-col border-r border-[#0E0E10]">
          {/* Header */}
          <div className="flex h-[26px] shrink-0 items-center justify-between border-b border-[#0E0E10] bg-[#212126] px-2 text-[11px]">
            <div className="flex min-w-0 items-center gap-2">
              <span className="truncate font-medium text-[#C8C8CC]">
                {sourceMedia ? sourceMedia.name : 'Source Viewer'}
              </span>
              <select
                value={sourceZoom}
                onChange={(e) => {
                  const v = e.target.value;
                  setSourceZoom(v === 'fit' ? 'fit' : Number(v) === 0.5 ? 0.5 : 1);
                }}
                className="h-[18px] rounded-[2px] border border-[#0E0E10] bg-[#1B1B1F] px-1 text-[10px] text-[#C8C8CC] outline-none"
              >
                <option value="fit">Fit</option>
                <option value="0.5">50%</option>
                <option value="1">100%</option>
              </select>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-[11px] tabular-nums text-[#C8C8CC]">
                {framesToTimecode(sourcePlayheadFrame, fps)}
              </span>
            </div>
          </div>

          {/* Preview area (draggable marked range) */}
          <div
            draggable={Boolean(sourceMedia)}
            onDragStart={handleSourceDragRange}
            title={
              sourceMedia
                ? 'Drag to timeline to place marked In/Out range'
                : 'Double-click a clip in Media Pool to inspect'
            }
            className="cs-scroll relative flex min-h-0 flex-1 items-center justify-center overflow-auto bg-[#141417] p-2"
          >
            {sourceMedia ? (
              sourceMedia.kind === 'video' ? (
                <video
                  ref={sourceVideoRef}
                  src={sourceMedia.url}
                  muted
                  playsInline
                  className={`aspect-video bg-black object-contain ${zoomStyle(sourceZoom)}`}
                />
              ) : sourceMedia.kind === 'image' ? (
                <img
                  src={sourceMedia.url}
                  alt={sourceMedia.name}
                  draggable={false}
                  className={`aspect-video bg-black object-contain ${zoomStyle(sourceZoom)}`}
                />
              ) : (
                <div className="flex aspect-video w-full max-w-[420px] flex-col items-center justify-center gap-2 border border-[#28282E] bg-[#1B2A22] px-4">
                  <span className="text-[11px] text-[#5EC185]">Audio Source</span>
                  <div className="flex h-16 w-full items-center gap-[1px]">
                    {(sourceMedia.waveform ?? []).slice(0, 64).map((v, i) => (
                      <div
                        key={i}
                        className="flex-1 bg-[#5EC185]"
                        style={{height: `${Math.max(8, v * 100)}%`}}
                      />
                    ))}
                  </div>
                </div>
              )
            ) : (
              <span className="text-[11px] text-[#66666E]">
                Double-click a clip in Media Pool
              </span>
            )}
          </div>

          {/* Scrub bar with In/Out highlight */}
          <div className="shrink-0 border-t border-[#0E0E10] bg-[#212126] px-2 pt-1.5 pb-1">
            <div
              onClick={(e) => {
                if (!sourceMedia) return;
                const rect = e.currentTarget.getBoundingClientRect();
                const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                setSourcePlayhead(Math.round(ratio * sourceMedia.durationFrames));
              }}
              className="relative mb-1.5 h-[8px] w-full cursor-pointer rounded-[1px] bg-[#141417]"
            >
              {sourceMedia && (sourceInFrame !== null || sourceOutFrame !== null) && (
                <div
                  className="absolute bottom-0 top-0 bg-[#E64B3D]/35"
                  style={{
                    left: `${((sourceInFrame ?? 0) / srcMaxFrames) * 100}%`,
                    width: `${(((sourceOutFrame ?? sourceMedia.durationFrames) - (sourceInFrame ?? 0)) / srcMaxFrames) * 100}%`,
                  }}
                />
              )}
              <div
                className="absolute bottom-0 top-0 w-[2px] bg-[#E64B3D]"
                style={{left: `${(sourcePlayheadFrame / srcMaxFrames) * 100}%`}}
              />
            </div>

            {/* Transport */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  title="Mark In (I)"
                  disabled={!sourceMedia}
                  onClick={() => setSourceIn(sourcePlayheadFrame)}
                  className="rounded-[2px] border border-[#0E0E10] bg-[#2C2C34] px-1.5 py-0.5 text-[10px] font-medium text-[#C8C8CC] hover:text-white disabled:opacity-40"
                >
                  I
                </button>
                <button
                  type="button"
                  title="Mark Out (O)"
                  disabled={!sourceMedia}
                  onClick={() => setSourceOut(sourcePlayheadFrame)}
                  className="rounded-[2px] border border-[#0E0E10] bg-[#2C2C34] px-1.5 py-0.5 text-[10px] font-medium text-[#C8C8CC] hover:text-white disabled:opacity-40"
                >
                  O
                </button>
                <button
                  type="button"
                  title="Insert range to timeline"
                  disabled={!sourceMedia}
                  onClick={() =>
                    sourceMedia &&
                    placeMediaOnTimeline(sourceMedia.id, null, getPlayheadFrame(), {
                      sourceIn: sourceInFrame ?? 0,
                      sourceOut: sourceOutFrame ?? sourceMedia.durationFrames,
                    })
                  }
                  className="rounded-[2px] border border-[#0E0E10] bg-[#2C2C34] px-1.5 py-0.5 text-[10px] text-[#C8C8CC] hover:bg-[#E64B3D] hover:text-white disabled:opacity-40"
                >
                  To TL
                </button>
              </div>
              <div className="flex items-center gap-1 text-[#C8C8CC]">
                <button
                  type="button"
                  onClick={() => setSourcePlayhead(0)}
                  className="rounded-[2px] p-1 hover:bg-[#34343D] hover:text-white"
                  title="First frame"
                >
                  <SkipBack className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => setSourcePlaying(false)}
                  className="rounded-[2px] p-1 hover:bg-[#34343D] hover:text-white"
                  title="Stop"
                >
                  <Square className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  disabled={!sourceMedia}
                  onClick={() => setSourcePlaying((p) => !p)}
                  className="rounded-[2px] p-1 hover:bg-[#34343D] hover:text-white disabled:opacity-40"
                  title="Play / Pause"
                >
                  {sourcePlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                </button>
                <button
                  type="button"
                  onClick={() => sourceMedia && setSourcePlayhead(sourceMedia.durationFrames)}
                  className="rounded-[2px] p-1 hover:bg-[#34343D] hover:text-white"
                  title="Last frame"
                >
                  <SkipForward className="h-3 w-3" />
                </button>
              </div>
              <span className="font-mono text-[9.5px] tabular-nums text-[#85858C]">
                {sourceInFrame !== null ? `I:${framesToTimecode(sourceInFrame, fps)}` : ''}
                {sourceOutFrame !== null ? ` O:${framesToTimecode(sourceOutFrame, fps)}` : ''}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* TIMELINE VIEWER */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="flex h-[26px] shrink-0 items-center justify-between border-b border-[#0E0E10] bg-[#212126] px-2 text-[11px]">
          <div className="flex min-w-0 items-center gap-2">
            <span className="truncate font-medium text-white">{projectName}</span>
            <select
              value={timelineZoom}
              onChange={(e) => {
                const v = e.target.value;
                setTimelineZoom(v === 'fit' ? 'fit' : Number(v) === 0.5 ? 0.5 : 1);
              }}
              className="h-[18px] rounded-[2px] border border-[#0E0E10] bg-[#1B1B1F] px-1 text-[10px] text-[#C8C8CC] outline-none"
            >
              <option value="fit">Fit</option>
              <option value="0.5">50%</option>
              <option value="1">100%</option>
            </select>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-[11px] tabular-nums text-white">
              {framesToTimecode(tlFrameState, fps)}
            </span>
            <button
              type="button"
              onClick={toggleSingleViewerMode}
              title={singleViewerMode ? 'Switch to Dual Viewers' : 'Switch to Single Viewer'}
              className="rounded-[2px] p-0.5 text-[#85858C] hover:bg-[#34343D] hover:text-white"
            >
              {singleViewerMode ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>

        <div className="cs-scroll relative flex min-h-0 flex-1 items-center justify-center overflow-auto bg-[#141417] p-2">
          <canvas
            ref={canvasRef}
            width={DEFAULT_WIDTH}
            height={DEFAULT_HEIGHT}
            onPointerDown={handleCanvasPointerDown}
            onPointerMove={handleCanvasPointerMove}
            onPointerUp={handleCanvasPointerUp}
            className={`aspect-video bg-black shadow-none ${
              selectedActiveVideoClip && !isPlaying ? 'cursor-move' : 'cursor-default'
            } ${zoomStyle(timelineZoom)}`}
          />
        </div>

        {/* Scrub bar & Transport */}
        <div className="shrink-0 border-t border-[#0E0E10] bg-[#212126] px-2 pt-1.5 pb-1">
          <div
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
              setPlayheadFrameImmediate(Math.round(ratio * maxTlFrames));
            }}
            className="relative mb-1.5 h-[8px] w-full cursor-pointer rounded-[1px] bg-[#141417]"
          >
            <div
              className="absolute bottom-0 top-0 w-[2px] bg-[#E64B3D]"
              style={{left: `${Math.min(100, (tlFrameState / maxTlFrames) * 100)}%`}}
            />
          </div>

          <div className="flex items-center justify-center gap-1.5 text-[#C8C8CC]">
            <button
              type="button"
              onClick={() => setPlayheadFrameImmediate(0)}
              title="First frame (Home)"
              className="rounded-[2px] p-1 hover:bg-[#34343D] hover:text-white"
            >
              <SkipBack className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setIsPlaying(true, -1)}
              title="Play reverse (J)"
              className={`rounded-[2px] p-1 hover:bg-[#34343D] hover:text-white ${
                isPlaying && playbackRate < 0 ? 'bg-[#3A3A44] text-[#E64B3D]' : ''
              }`}
            >
              <StepBack className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setIsPlaying(false, 0)}
              title="Stop (K)"
              className="rounded-[2px] p-1 hover:bg-[#34343D] hover:text-white"
            >
              <Square className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => setIsPlaying(!isPlaying, 1)}
              title="Play / Pause (Space)"
              className={`rounded-[2px] p-1 hover:bg-[#34343D] hover:text-white ${
                isPlaying && playbackRate > 0 ? 'bg-[#3A3A44] text-[#E64B3D]' : ''
              }`}
            >
              {isPlaying && playbackRate > 0 ? (
                <Pause className="h-3.5 w-3.5" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setPlayheadFrameImmediate(getMaxTimelineFrame())}
              title="Last frame (End)"
              className="rounded-[2px] p-1 hover:bg-[#34343D] hover:text-white"
            >
              <SkipForward className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={toggleLoop}
              title="Loop Playback"
              className={`ml-1 rounded-[2px] p-1 hover:bg-[#34343D] ${
                loopPlayback ? 'text-[#E64B3D]' : 'text-[#85858C] hover:text-white'
              }`}
            >
              <Repeat className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
