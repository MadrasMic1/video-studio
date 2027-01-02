import {
  Bookmark,
  Eye,
  EyeOff,
  Film,
  Link2,
  Lock,
  Plus,
  Trash2,
  Unlock,
} from 'lucide-react';
import React, {useEffect, useMemo, useRef, useState} from 'react';
import {buildDemoProject} from '../mediaUtils';
import {findSnapFrame, getClipEnd, getTimelineDurationFrames} from '../operations';
import {
  getPlayheadFrame,
  setPlayheadFrameImmediate,
  subscribePlayhead,
  useCutStudioStore,
} from '../store';
import {framesToTimecode} from '../timecode';
import {
  CLIP_COLOR_PRESETS,
  Clip,
  MediaItem,
  Track,
  TransitionType,
} from '../types';

const HEADER_WIDTH = 152;
const RULER_HEIGHT = 28;

interface TimelinePanelProps {
  onTriggerImport: () => void;
  scrollContainerRef?: React.RefObject<HTMLDivElement | null>;
}

interface ContextMenuState {
  x: number;
  y: number;
  clipId: string;
}

export function TimelinePanel({onTriggerImport, scrollContainerRef}: TimelinePanelProps) {
  const {
    tracks,
    clips,
    transitions,
    markers,
    mediaItems,
    selectedClipIds,
    selectedTransitionId,
    toolMode,
    snapping,
    linkedSelection,
    pixelsPerFrame,
    fps,
    selectClips,
    selectTransition,
    clearSelection,
    beginTransaction,
    commitTransaction,
    moveSelectedClipsLive,
    trimClipLive,
    rollEditLive,
    splitAtFrame,
    deleteSelected,
    toggleEnableSelected,
    toggleLinkSelected,
    setClipSpeed,
    setClipColor,
    copySelected,
    cutSelected,
    pasteAtPlayhead,
    updateClipFade,
    placeMediaOnTimeline,
    insertTitleOrGenerator,
    addEffectToClip,
    addTransition,
    addTrack,
    deleteTrack,
    renameTrack,
    resizeTrack,
    updateTrack,
    setPixelsPerFrame,
    loadDemoData,
  } = useCutStudioStore();

  const mediaById = useMemo(() => {
    const map: Record<string, MediaItem> = {};
    for (const m of mediaItems) map[m.id] = m;
    return map;
  }, [mediaItems]);

  const videoTracks = useMemo(
    () => tracks.filter((t) => t.kind === 'video').sort((a, b) => b.order - a.order),
    [tracks],
  );
  const audioTracks = useMemo(
    () => tracks.filter((t) => t.kind === 'audio').sort((a, b) => a.order - b.order),
    [tracks],
  );
  const orderedTracks = useMemo(
    () => [...videoTracks, ...audioTracks],
    [videoTracks, audioTracks],
  );

  const localScrollRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = scrollContainerRef ?? localScrollRef;
  const headerScrollRef = useRef<HTMLDivElement | null>(null);
  const tcReadoutRef = useRef<HTMLDivElement | null>(null);
  const playheadLineRef = useRef<HTMLDivElement | null>(null);
  const [snapLineFrame, setSnapLineFrame] = useState<number | null>(null);
  const [editingTrackId, setEditingTrackId] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [marquee, setMarquee] = useState<{x0: number; y0: number; x1: number; y1: number} | null>(null);

  // Sync playhead & big timecode via direct DOM updates (zero clip re-renders)
  useEffect(() => {
    const apply = (frame: number) => {
      if (tcReadoutRef.current) {
        tcReadoutRef.current.textContent = framesToTimecode(frame, fps);
      }
      if (playheadLineRef.current) {
        playheadLineRef.current.style.transform = `translateX(${frame * pixelsPerFrame}px)`;
      }
    };
    apply(getPlayheadFrame());
    return subscribePlayhead(apply);
  }, [pixelsPerFrame, fps]);

  // Dismiss context menu
  useEffect(() => {
    if (!contextMenu) return;
    const onDown = () => setContextMenu(null);
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [contextMenu]);

  const totalFrames = Math.max(getTimelineDurationFrames(clips) + fps * 20, fps * 45);
  const timelineWidthPx = Math.max(1200, totalFrames * pixelsPerFrame);

  // Compute ruler tick interval
  const rulerTicks = useMemo(() => {
    const minPxPerMajor = 78;
    const rawFrames = minPxPerMajor / pixelsPerFrame;
    const candidates = [1, 2, 4, 6, 12, 24, 48, 120, 240, 480, 720, 1440, 3600];
    const majorStep = candidates.find((c) => c >= rawFrames) ?? 3600;
    const minorStep = majorStep >= 24 ? Math.round(majorStep / 4) : Math.max(1, Math.round(majorStep / 2));
    const list: {frame: number; major: boolean}[] = [];
    for (let f = 0; f <= totalFrames; f += minorStep) {
      list.push({frame: f, major: f % majorStep === 0});
    }
    return list;
  }, [pixelsPerFrame, totalFrames]);

  // --- Drag state ref for clips / trim / roll / fade / playhead ---
  const dragRef = useRef<{
    kind: 'playhead' | 'move' | 'trim-left' | 'trim-right' | 'roll' | 'fade-in' | 'fade-out' | 'resize-track' | 'marquee';
    startX: number;
    startY: number;
    initialClips?: Clip[];
    clipId?: string;
    leftClipId?: string;
    rightClipId?: string;
    trackId?: string;
    startHeight?: number;
    initialFade?: number;
  } | null>(null);

  const clientXToFrame = (clientX: number): number => {
    const scroller = scrollRef.current;
    if (!scroller) return 0;
    const rect = scroller.getBoundingClientRect();
    const x = clientX - rect.left + scroller.scrollLeft;
    return Math.max(0, Math.round(x / pixelsPerFrame));
  };

  const trackAtClientY = (clientY: number): Track | null => {
    const laneEls = scrollRef.current?.querySelectorAll('[data-track-id]');
    if (laneEls) {
      for (const el of Array.from(laneEls)) {
        const rect = el.getBoundingClientRect();
        if (clientY >= rect.top && clientY <= rect.bottom) {
          const id = el.getAttribute('data-track-id');
          return tracks.find((t) => t.id === id) ?? null;
        }
      }
    }
    return null;
  };

  const handleGlobalPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d) return;

    if (d.kind === 'playhead') {
      const f = clientXToFrame(e.clientX);
      setPlayheadFrameImmediate(f);
      return;
    }

    if (d.kind === 'resize-track' && d.trackId && typeof d.startHeight === 'number') {
      resizeTrack(d.trackId, d.startHeight + (e.clientY - d.startY));
      return;
    }

    if (d.kind === 'marquee') {
      setMarquee((prev) => (prev ? {...prev, x1: e.clientX, y1: e.clientY} : null));
      return;
    }

    const dxPx = e.clientX - d.startX;
    let deltaFrames = Math.round(dxPx / pixelsPerFrame);
    const thresholdFrames = Math.max(2, Math.round(10 / pixelsPerFrame));

    if (d.kind === 'move' && d.initialClips && d.clipId) {
      const anchor = d.initialClips.find((c) => c.id === d.clipId);
      let snapped: number | null = null;
      if (anchor && snapping) {
        const ignore = new Set(useCutStudioStore.getState().selectedClipIds);
        const startCand = anchor.startFrame + deltaFrames;
        const snapStart = findSnapFrame(startCand, d.initialClips, getPlayheadFrame(), markers, ignore, thresholdFrames);
        const endCand = startCand + anchor.durationFrames;
        const snapEnd = findSnapFrame(endCand, d.initialClips, getPlayheadFrame(), markers, ignore, thresholdFrames);
        if (snapStart !== null) {
          deltaFrames = snapStart - anchor.startFrame;
          snapped = snapStart;
        } else if (snapEnd !== null) {
          deltaFrames = snapEnd - (anchor.startFrame + anchor.durationFrames);
          snapped = snapEnd;
        }
      }
      setSnapLineFrame(snapped);
      const hoveredTrack = trackAtClientY(e.clientY);
      moveSelectedClipsLive(
        d.initialClips,
        deltaFrames,
        hoveredTrack ? {targetTrackId: hoveredTrack.id, anchorClipId: d.clipId} : undefined,
      );
      return;
    }

    if ((d.kind === 'trim-left' || d.kind === 'trim-right') && d.initialClips && d.clipId) {
      const anchor = d.initialClips.find((c) => c.id === d.clipId);
      let snapped: number | null = null;
      if (anchor && snapping) {
        const edgeFrame = d.kind === 'trim-left' ? anchor.startFrame : getClipEnd(anchor);
        const s = findSnapFrame(edgeFrame + deltaFrames, d.initialClips, getPlayheadFrame(), markers, new Set([d.clipId]), thresholdFrames);
        if (s !== null) {
          deltaFrames = s - edgeFrame;
          snapped = s;
        }
      }
      setSnapLineFrame(snapped);
      trimClipLive(
        d.initialClips,
        d.clipId,
        d.kind === 'trim-left' ? 'left' : 'right',
        deltaFrames,
        toolMode === 'trim',
      );
      return;
    }

    if (d.kind === 'roll' && d.initialClips && d.leftClipId && d.rightClipId) {
      rollEditLive(d.initialClips, d.leftClipId, d.rightClipId, deltaFrames);
      return;
    }

    if ((d.kind === 'fade-in' || d.kind === 'fade-out') && d.clipId && typeof d.initialFade === 'number') {
      const nextFade =
        d.kind === 'fade-in' ? d.initialFade + deltaFrames : d.initialFade - deltaFrames;
      updateClipFade(d.clipId, d.kind === 'fade-in' ? 'in' : 'out', nextFade);
    }
  };

  const handleGlobalPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (d.kind === 'marquee' && marquee && scrollRef.current) {
      const rect = scrollRef.current.getBoundingClientRect();
      const xMin = Math.min(marquee.x0, marquee.x1) - rect.left + scrollRef.current.scrollLeft;
      const xMax = Math.max(marquee.x0, marquee.x1) - rect.left + scrollRef.current.scrollLeft;
      const yMin = Math.min(marquee.y0, marquee.y1);
      const yMax = Math.max(marquee.y0, marquee.y1);
      if (xMax - xMin > 4 || yMax - yMin > 4) {
        const hitIds: string[] = [];
        const laneEls = scrollRef.current.querySelectorAll('[data-track-id]');
        laneEls.forEach((lane) => {
          const lr = lane.getBoundingClientRect();
          if (lr.bottom < yMin || lr.top > yMax) return;
          const tid = lane.getAttribute('data-track-id');
          for (const c of clips) {
            if (c.trackId !== tid) continue;
            const cx0 = c.startFrame * pixelsPerFrame;
            const cx1 = getClipEnd(c) * pixelsPerFrame;
            if (cx1 >= xMin && cx0 <= xMax) hitIds.push(c.id);
          }
        });
        selectClips(hitIds);
      }
      setMarquee(null);
    }

    if (['move', 'trim-left', 'trim-right', 'roll', 'fade-in', 'fade-out'].includes(d.kind)) {
      commitTransaction();
    }
    setSnapLineFrame(null);
    dragRef.current = null;
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      scroller.scrollLeft += e.deltaY;
    } else if (e.altKey) {
      e.preventDefault();
      const rect = scroller.getBoundingClientRect();
      const cursorX = e.clientX - rect.left + scroller.scrollLeft;
      const cursorFrame = cursorX / pixelsPerFrame;
      const factor = e.deltaY < 0 ? 1.18 : 0.85;
      const nextPpf = Math.max(0.2, Math.min(24, pixelsPerFrame * factor));
      setPixelsPerFrame(nextPpf);
      requestAnimationFrame(() => {
        if (scrollRef.current) {
          scrollRef.current.scrollLeft = Math.max(0, cursorFrame * nextPpf - (e.clientX - rect.left));
        }
      });
    }
  };

  const handleLaneDrop = (e: React.DragEvent<HTMLDivElement>, track: Track) => {
    e.preventDefault();
    const dropFrame = clientXToFrame(e.clientX);

    const mediaPayload = e.dataTransfer.getData('application/x-cutstudio-media');
    if (mediaPayload) {
      try {
        const parsed = JSON.parse(mediaPayload) as {
          mediaId: string;
          sourceIn?: number;
          sourceOut?: number;
        };
        placeMediaOnTimeline(parsed.mediaId, track.id, dropFrame, {
          sourceIn: parsed.sourceIn,
          sourceOut: parsed.sourceOut,
        });
      } catch {
        // ignore invalid payload
      }
      return;
    }

    const fxPayload = e.dataTransfer.getData('application/x-cutstudio-effect');
    if (fxPayload) {
      try {
        const fx = JSON.parse(fxPayload) as {
          kind: string;
          titleVariant?: 'text' | 'lower-third';
          transitionType?: TransitionType;
          effectType?: 'blur' | 'brightness-contrast' | 'saturation' | 'black-and-white';
        };
        if (fx.kind === 'title') {
          insertTitleOrGenerator('title', fx.titleVariant ?? 'text', track.id, dropFrame);
        } else if (fx.kind === 'generator') {
          insertTitleOrGenerator('generator', 'solid-color', track.id, dropFrame);
        } else if (fx.kind === 'transition' && fx.transitionType) {
          // Snap transition to nearest cut point on track
          const trackClips = clips.filter((c) => c.trackId === track.id);
          let bestCut = dropFrame;
          let bestDist = 48;
          for (const c of trackClips) {
            for (const edge of [c.startFrame, getClipEnd(c)]) {
              const dist = Math.abs(edge - dropFrame);
              if (dist < bestDist) {
                bestDist = dist;
                bestCut = edge;
              }
            }
          }
          addTransition(track.id, bestCut, fx.transitionType, 24);
        } else if (fx.kind === 'filter' && fx.effectType) {
          const hit = clips.find(
            (c) =>
              c.trackId === track.id &&
              dropFrame >= c.startFrame &&
              dropFrame <= getClipEnd(c),
          );
          if (hit) addEffectToClip(hit.id, fx.effectType);
        }
      } catch {
        // ignore
      }
    }
  };

  const renderClipWaveform = (media: MediaItem | undefined) => {
    const wf = media?.waveform;
    if (!wf || wf.length === 0) return null;
    return (
      <svg
        viewBox={`0 0 ${wf.length} 40`}
        preserveAspectRatio="none"
        className="pointer-events-none h-full w-full opacity-75"
      >
        {wf.map((peak, i) => {
          const h = Math.max(2, peak * 36);
          return (
            <rect
              key={i}
              x={i}
              y={(40 - h) / 2}
              width={0.85}
              height={h}
              fill="#B5F2CE"
            />
          );
        })}
      </svg>
    );
  };

  const getClipBg = (clip: Clip): string => {
    if (clip.color) return clip.color;
    if (clip.kind === 'audio') return '#3F8F5F';
    if (clip.kind === 'title') return '#B08A5B';
    if (clip.kind === 'generator') return '#6E5A8A';
    return '#4A7BA6';
  };

  const contextClip = contextMenu
    ? clips.find((c) => c.id === contextMenu.clipId) ?? null
    : null;

  return (
    <div
      className="relative flex min-h-0 min-w-0 flex-1 overflow-hidden bg-[#1B1B1F] select-none"
      onPointerMove={handleGlobalPointerMove}
      onPointerUp={handleGlobalPointerUp}
      onWheel={handleWheel}
    >
      {/* Left Fixed Track Headers Column */}
      <div
        className="flex shrink-0 flex-col border-r border-[#0E0E10] bg-[#212126]"
        style={{width: HEADER_WIDTH}}
      >
        {/* Top-left large current timecode */}
        <div className="flex h-[28px] shrink-0 items-center justify-between border-b border-[#0E0E10] bg-[#1B1B1F] px-2">
          <div
            ref={tcReadoutRef}
            className="font-mono text-[13px] font-semibold tracking-tight tabular-nums text-[#E64B3D]"
          >
            00:00:00:00
          </div>
          <div className="flex gap-0.5">
            <button
              type="button"
              onClick={() => addTrack('video')}
              title="Add Video Track"
              className="rounded-[2px] bg-[#2B2B33] px-1 text-[9.5px] font-semibold text-[#C8C8CC] hover:bg-[#4A7BA6] hover:text-white"
            >
              +V
            </button>
            <button
              type="button"
              onClick={() => addTrack('audio')}
              title="Add Audio Track"
              className="rounded-[2px] bg-[#2B2B33] px-1 text-[9.5px] font-semibold text-[#C8C8CC] hover:bg-[#3F8F5F] hover:text-white"
            >
              +A
            </button>
          </div>
        </div>

        {/* Scroll-synced Track Headers */}
        <div
          ref={headerScrollRef}
          onScroll={(e) => {
            if (scrollRef.current && scrollRef.current.scrollTop !== e.currentTarget.scrollTop) {
              scrollRef.current.scrollTop = e.currentTarget.scrollTop;
            }
          }}
          className="cs-scroll min-h-0 flex-1 overflow-y-auto overflow-x-hidden"
        >
          {orderedTracks.map((track, idx) => {
            const isDividerBelow = idx === videoTracks.length - 1;
            return (
              <div
                key={track.id}
                style={{height: track.height}}
                className={`group relative flex items-center justify-between border-b px-1.5 ${
                  isDividerBelow ? 'border-b-2 border-b-[#0E0E10]' : 'border-b-[#0E0E10]'
                } ${track.kind === 'video' ? 'bg-[#26262C]' : 'bg-[#23252A]'}`}
              >
                {/* Left Track Badge */}
                <div className="flex min-w-0 flex-1 items-center gap-1.5">
                  <span
                    className="h-full w-[3px] shrink-0 rounded-[1px]"
                    style={{
                      backgroundColor: track.kind === 'video' ? '#4A7BA6' : '#3F8F5F',
                    }}
                  />
                  {editingTrackId === track.id ? (
                    <input
                      autoFocus
                      defaultValue={track.name}
                      onBlur={(e) => {
                        renameTrack(track.id, e.target.value);
                        setEditingTrackId(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          renameTrack(track.id, e.currentTarget.value);
                          setEditingTrackId(null);
                        } else if (e.key === 'Escape') {
                          setEditingTrackId(null);
                        }
                      }}
                      className="w-[46px] bg-[#1B1B1F] px-1 text-[10.5px] text-white outline-none"
                    />
                  ) : (
                    <span
                      onDoubleClick={() => setEditingTrackId(track.id)}
                      title="Double-click to rename track"
                      className="cursor-text truncate text-[11px] font-semibold text-[#D8D8DE]"
                    >
                      {track.name}
                    </span>
                  )}
                </div>

                {/* Track controls */}
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => updateTrack(track.id, {autoSelect: !track.autoSelect})}
                    title="Auto-Select"
                    className={`rounded-[2px] px-1 py-0.5 text-[9px] font-bold ${
                      track.autoSelect
                        ? 'bg-[#3D4D61] text-white'
                        : 'text-[#66666E] hover:text-white'
                    }`}
                  >
                    AS
                  </button>
                  <button
                    type="button"
                    onClick={() => updateTrack(track.id, {locked: !track.locked})}
                    title={track.locked ? 'Unlock Track' : 'Lock Track'}
                    className={`rounded-[2px] p-0.5 ${
                      track.locked ? 'text-[#E64B3D]' : 'text-[#787882] hover:text-white'
                    }`}
                  >
                    {track.locked ? (
                      <Lock className="h-3 w-3" />
                    ) : (
                      <Unlock className="h-3 w-3" />
                    )}
                  </button>
                  {track.kind === 'video' ? (
                    <button
                      type="button"
                      onClick={() => updateTrack(track.id, {enabled: !track.enabled})}
                      title={track.enabled ? 'Disable Video Track' : 'Enable Video Track'}
                      className={`rounded-[2px] p-0.5 ${
                        track.enabled ? 'text-[#C8C8CC] hover:text-white' : 'text-[#E64B3D]'
                      }`}
                    >
                      {track.enabled ? (
                        <Eye className="h-3 w-3" />
                      ) : (
                        <EyeOff className="h-3 w-3" />
                      )}
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => updateTrack(track.id, {solo: !track.solo})}
                        title="Solo"
                        className={`rounded-[2px] px-1 py-0.5 text-[9px] font-bold ${
                          track.solo
                            ? 'bg-[#D4A62A] text-black'
                            : 'text-[#787882] hover:text-white'
                        }`}
                      >
                        S
                      </button>
                      <button
                        type="button"
                        onClick={() => updateTrack(track.id, {muted: !track.muted})}
                        title="Mute"
                        className={`rounded-[2px] px-1 py-0.5 text-[9px] font-bold ${
                          track.muted
                            ? 'bg-[#E64B3D] text-white'
                            : 'text-[#787882] hover:text-white'
                        }`}
                      >
                        M
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => deleteTrack(track.id)}
                    title="Delete Track"
                    className="hidden rounded-[2px] p-0.5 text-[#787882] hover:text-[#E64B3D] group-hover:block"
                  >
                    <Trash2 className="h-2.5 w-2.5" />
                  </button>
                </div>

                {/* Bottom resize handle */}
                <div
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    dragRef.current = {
                      kind: 'resize-track',
                      startX: e.clientX,
                      startY: e.clientY,
                      trackId: track.id,
                      startHeight: track.height,
                    };
                    e.currentTarget.setPointerCapture(e.pointerId);
                  }}
                  className="absolute bottom-0 left-0 right-0 h-[4px] cursor-ns-resize hover:bg-[#E64B3D]/70"
                />
              </div>
            );
          })}
        </div>
      </div>

      {/* Scrollable Timeline Canvas */}
      <div
        ref={scrollRef}
        onScroll={(e) => {
          if (headerScrollRef.current && headerScrollRef.current.scrollTop !== e.currentTarget.scrollTop) {
            headerScrollRef.current.scrollTop = e.currentTarget.scrollTop;
          }
        }}
        className="cs-scroll relative min-h-0 min-w-0 flex-1 overflow-auto bg-[#1B1B1F]"
      >
        <div
          className="relative flex min-h-full flex-col"
          style={{width: timelineWidthPx}}
        >
          {/* Timecode Ruler */}
          <div
            onPointerDown={(e) => {
              e.stopPropagation();
              setPlayheadFrameImmediate(clientXToFrame(e.clientX));
              dragRef.current = {kind: 'playhead', startX: e.clientX, startY: e.clientY};
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            style={{height: RULER_HEIGHT}}
            className="sticky top-0 z-30 shrink-0 cursor-ew-resize border-b border-[#0E0E10] bg-[#212126]"
          >
            {rulerTicks.map((t) => (
              <div
                key={t.frame}
                className="pointer-events-none absolute bottom-0 flex flex-col items-start"
                style={{left: t.frame * pixelsPerFrame}}
              >
                {t.major && (
                  <span className="mb-0.5 pl-1 font-mono text-[9.5px] tabular-nums text-[#85858C]">
                    {framesToTimecode(t.frame, fps)}
                  </span>
                )}
                <div
                  className={t.major ? 'h-[7px] w-px bg-[#70707A]' : 'h-[4px] w-px bg-[#44444E]'}
                />
              </div>
            ))}

            {/* Markers */}
            {markers.map((m) => (
              <div
                key={m.id}
                title={`${m.name}${m.note ? `: ${m.note}` : ''}`}
                style={{left: m.frame * pixelsPerFrame}}
                className="pointer-events-none absolute top-0 flex -translate-x-1/2 flex-col items-center"
              >
                <Bookmark className="h-3 w-3 fill-[#E64B3D] text-[#E64B3D]" />
              </div>
            ))}
          </div>

          {/* Track Lanes */}
          <div
            className="relative flex-1"
            onPointerDown={(e) => {
              if (e.target === e.currentTarget || (e.target as HTMLElement).hasAttribute('data-track-id')) {
                clearSelection();
                dragRef.current = {kind: 'marquee', startX: e.clientX, startY: e.clientY};
                setMarquee({x0: e.clientX, y0: e.clientY, x1: e.clientX, y1: e.clientY});
                e.currentTarget.setPointerCapture(e.pointerId);
              }
            }}
          >
            {orderedTracks.map((track, idx) => {
              const isDividerBelow = idx === videoTracks.length - 1;
              const trackClips = clips
                .filter((c) => c.trackId === track.id)
                .sort((a, b) => a.startFrame - b.startFrame);
              const trackTransitions = transitions.filter((t) => t.trackId === track.id);

              return (
                <div
                  key={track.id}
                  data-track-id={track.id}
                  style={{height: track.height}}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => handleLaneDrop(e, track)}
                  className={`relative border-b ${
                    isDividerBelow
                      ? 'border-b-2 border-b-[#0E0E10]'
                      : 'border-b-[#24242A]'
                  } ${track.kind === 'video' ? 'bg-[#1D1D22]' : 'bg-[#191B1F]'}`}
                >
                  {/* Clips */}
                  {trackClips.map((clip, cIdx) => {
                    const isSelected = selectedClipIds.includes(clip.id);
                    const leftPx = clip.startFrame * pixelsPerFrame;
                    const widthPx = Math.max(8, clip.durationFrames * pixelsPerFrame);
                    const media = mediaById[clip.mediaId];
                    const nextClip = trackClips[cIdx + 1];
                    const hasAdjacentCut = nextClip && nextClip.startFrame === getClipEnd(clip);

                    return (
                      <div
                        key={clip.id}
                        style={{
                          left: leftPx,
                          width: widthPx,
                          backgroundColor: getClipBg(clip),
                        }}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          if (!isSelected) selectClips([clip.id]);
                          setContextMenu({x: e.clientX, y: e.clientY, clipId: clip.id});
                        }}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => {
                          const fxRaw = e.dataTransfer.getData('application/x-cutstudio-effect');
                          if (fxRaw) {
                            e.stopPropagation();
                            e.preventDefault();
                            try {
                              const fx = JSON.parse(fxRaw);
                              if (fx.kind === 'filter' && fx.effectType) {
                                addEffectToClip(clip.id, fx.effectType);
                              } else if (fx.kind === 'transition' && fx.transitionType) {
                                addTransition(track.id, getClipEnd(clip), fx.transitionType, 24);
                              }
                            } catch {
                              // ignore
                            }
                          }
                        }}
                        onPointerDown={(e) => {
                          if (e.button !== 0) return;
                          e.stopPropagation();
                          if (toolMode === 'blade') {
                            splitAtFrame(clientXToFrame(e.clientX), clip.id);
                            return;
                          }
                          if (e.shiftKey || e.ctrlKey || e.metaKey) {
                            selectClips([clip.id], true);
                          } else if (!isSelected) {
                            selectClips([clip.id], false);
                          }
                          if (!track.locked) {
                            beginTransaction();
                            dragRef.current = {
                              kind: 'move',
                              startX: e.clientX,
                              startY: e.clientY,
                              initialClips: useCutStudioStore.getState().clips,
                              clipId: clip.id,
                            };
                            e.currentTarget.setPointerCapture(e.pointerId);
                          }
                        }}
                        className={`group absolute bottom-[2px] top-[2px] overflow-hidden rounded-[2px] border border-[#0E0E10] ${
                          toolMode === 'blade' ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'
                        } ${isSelected ? 'z-20 outline outline-2 outline-[#E64B3D]' : 'z-10'} ${
                          !clip.enabled ? 'opacity-40 grayscale' : ''
                        }`}
                      >
                        {/* Thumbnail Strip for Video/Image */}
                        {clip.kind !== 'audio' && media && media.thumbnails.length > 0 && (
                          <div className="pointer-events-none absolute inset-0 flex opacity-45">
                            {media.thumbnails.slice(0, 6).map((src, i) => (
                              <img
                                key={i}
                                src={src}
                                alt=""
                                draggable={false}
                                className="h-full flex-1 object-cover"
                              />
                            ))}
                          </div>
                        )}

                        {/* Waveform for Audio */}
                        {clip.kind === 'audio' && (
                          <div className="pointer-events-none absolute inset-x-0 bottom-0 top-[14px]">
                            {renderClipWaveform(media)}
                          </div>
                        )}

                        {/* Fade overlays */}
                        {clip.fadeIn > 0 && (
                          <div
                            className="pointer-events-none absolute bottom-0 left-0 top-0 bg-black/45"
                            style={{
                              width: Math.min(widthPx, clip.fadeIn * pixelsPerFrame),
                              clipPath: 'polygon(0 0, 100% 0, 0 100%)',
                            }}
                          />
                        )}
                        {clip.fadeOut > 0 && (
                          <div
                            className="pointer-events-none absolute bottom-0 right-0 top-0 bg-black/45"
                            style={{
                              width: Math.min(widthPx, clip.fadeOut * pixelsPerFrame),
                              clipPath: 'polygon(0 0, 100% 0, 100% 100%)',
                            }}
                          />
                        )}

                        {/* Clip Label */}
                        <div className="pointer-events-none relative z-10 flex items-center gap-1 bg-black/35 px-1.5 py-[1px] text-[10px] font-medium text-white">
                          {clip.linkedGroupId && linkedSelection && (
                            <Link2 className="h-2.5 w-2.5 shrink-0 opacity-75" />
                          )}
                          <span className="truncate">{clip.name}</span>
                          {clip.speed !== 1 && (
                            <span className="ml-auto shrink-0 rounded-[1px] bg-black/50 px-1 text-[8.5px] text-[#FFD166]">
                              {clip.speed}x
                            </span>
                          )}
                        </div>

                        {/* Effects badge */}
                        {clip.effects.length > 0 && (
                          <span className="pointer-events-none absolute bottom-0.5 right-1 rounded-[1px] bg-black/65 px-1 text-[8px] font-semibold text-[#E64B3D]">
                            FX×{clip.effects.length}
                          </span>
                        )}

                        {/* Fade Handles (top corners) */}
                        <div
                          title="Drag to fade in"
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            beginTransaction();
                            dragRef.current = {
                              kind: 'fade-in',
                              startX: e.clientX,
                              startY: e.clientY,
                              clipId: clip.id,
                              initialFade: clip.fadeIn,
                            };
                            e.currentTarget.setPointerCapture(e.pointerId);
                          }}
                          className="absolute left-0 top-0 z-20 h-[8px] w-[8px] cursor-ew-resize rounded-br-[2px] bg-white/0 hover:bg-white"
                        />
                        <div
                          title="Drag to fade out"
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            beginTransaction();
                            dragRef.current = {
                              kind: 'fade-out',
                              startX: e.clientX,
                              startY: e.clientY,
                              clipId: clip.id,
                              initialFade: clip.fadeOut,
                            };
                            e.currentTarget.setPointerCapture(e.pointerId);
                          }}
                          className="absolute right-0 top-0 z-20 h-[8px] w-[8px] cursor-ew-resize rounded-bl-[2px] bg-white/0 hover:bg-white"
                        />

                        {/* Left / Right Trim Edges */}
                        <div
                          onPointerDown={(e) => {
                            if (track.locked || toolMode === 'blade') return;
                            e.stopPropagation();
                            beginTransaction();
                            dragRef.current = {
                              kind: 'trim-left',
                              startX: e.clientX,
                              startY: e.clientY,
                              initialClips: useCutStudioStore.getState().clips,
                              clipId: clip.id,
                            };
                            e.currentTarget.setPointerCapture(e.pointerId);
                          }}
                          className="absolute bottom-0 left-0 top-0 z-20 w-[6px] cursor-ew-resize hover:bg-white/40"
                        />
                        <div
                          onPointerDown={(e) => {
                            if (track.locked || toolMode === 'blade') return;
                            e.stopPropagation();
                            beginTransaction();
                            dragRef.current =
                              toolMode === 'trim' && hasAdjacentCut && nextClip
                                ? {
                                    kind: 'roll',
                                    startX: e.clientX,
                                    startY: e.clientY,
                                    initialClips: useCutStudioStore.getState().clips,
                                    leftClipId: clip.id,
                                    rightClipId: nextClip.id,
                                  }
                                : {
                                    kind: 'trim-right',
                                    startX: e.clientX,
                                    startY: e.clientY,
                                    initialClips: useCutStudioStore.getState().clips,
                                    clipId: clip.id,
                                  };
                            e.currentTarget.setPointerCapture(e.pointerId);
                          }}
                          className="absolute bottom-0 right-0 top-0 z-20 w-[6px] cursor-ew-resize hover:bg-white/40"
                        />
                      </div>
                    );
                  })}

                  {/* Transitions */}
                  {trackTransitions.map((tr) => {
                    const left = (tr.cutFrame - tr.durationFrames / 2) * pixelsPerFrame;
                    const width = Math.max(12, tr.durationFrames * pixelsPerFrame);
                    const isTrSel = tr.id === selectedTransitionId;
                    return (
                      <div
                        key={tr.id}
                        style={{left, width}}
                        onClick={(e) => {
                          e.stopPropagation();
                          selectTransition(tr.id);
                        }}
                        title={`${tr.type} (${tr.durationFrames}f)`}
                        className={`absolute bottom-[3px] top-[3px] z-20 flex cursor-pointer items-center justify-center rounded-[2px] border text-[9px] font-semibold text-white ${
                          isTrSel
                            ? 'border-[#E64B3D] bg-[#E64B3D]/80'
                            : 'border-white/50 bg-black/55 hover:bg-black/75'
                        }`}
                      >
                        <span className="truncate px-0.5">
                          {tr.type === 'cross-dissolve'
                            ? 'CD'
                            : tr.type === 'dip-to-color'
                              ? 'DC'
                              : tr.type === 'wipe'
                                ? 'WP'
                                : 'AF'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              );
            })}

            {/* Empty Timeline Prompt */}
            {clips.length === 0 && (
              <div className="pointer-events-auto sticky left-0 right-0 flex w-full max-w-[600px] items-center gap-3 px-6 py-5">
                <Film className="h-5 w-5 shrink-0 text-[#55555F]" />
                <div className="text-[11px] text-[#85858C]">
                  <span className="font-medium text-[#C8C8CC]">Timeline is empty.</span>{' '}
                  Drag clips from the Media Pool or start with a sample sequence.
                </div>
                <button
                  type="button"
                  onClick={onTriggerImport}
                  className="shrink-0 rounded-[2px] bg-[#3A3A44] px-2.5 py-1 text-[10.5px] font-medium text-white hover:bg-[#4B4B57]"
                >
                  Import Media
                </button>
                <button
                  type="button"
                  onClick={() => loadDemoData(buildDemoProject(tracks))}
                  className="shrink-0 rounded-[2px] bg-[#E64B3D] px-2.5 py-1 text-[10.5px] font-medium text-white hover:bg-[#CF3F32]"
                >
                  Load demo project
                </button>
              </div>
            )}

            {/* Snap guide line */}
            {snapLineFrame !== null && (
              <div
                className="pointer-events-none absolute bottom-0 top-0 z-40 w-[1px] bg-[#FFD166]"
                style={{left: snapLineFrame * pixelsPerFrame}}
              />
            )}
          </div>

          {/* Playhead vertical line (updated directly via DOM ref) */}
          <div
            ref={playheadLineRef}
            className="pointer-events-none absolute bottom-0 left-0 top-0 z-40 w-[1.5px] bg-[#E64B3D]"
            style={{transform: 'translateX(0px)'}}
          >
            <div className="absolute -left-[5px] top-0 h-[10px] w-[11px] bg-[#E64B3D]" style={{clipPath: 'polygon(0 0, 100% 0, 100% 55%, 50% 100%, 0 55%)'}} />
          </div>
        </div>
      </div>

      {/* Marquee Selection Box */}
      {marquee && (
        <div
          className="pointer-events-none fixed z-[200] border border-[#E64B3D] bg-[#E64B3D]/15"
          style={{
            left: Math.min(marquee.x0, marquee.x1),
            top: Math.min(marquee.y0, marquee.y1),
            width: Math.abs(marquee.x1 - marquee.x0),
            height: Math.abs(marquee.y1 - marquee.y0),
          }}
        />
      )}

      {/* Right-click Clip Context Menu */}
      {contextMenu && contextClip && (
        <div
          onMouseDown={(e) => e.stopPropagation()}
          style={{left: contextMenu.x, top: contextMenu.y}}
          className="fixed z-[300] min-w-[180px] rounded-[3px] border border-[#0E0E10] bg-[#28282E] py-1 text-[11px] text-[#C8C8CC] shadow-2xl"
        >
          {[
            {label: 'Cut', action: cutSelected},
            {label: 'Copy', action: copySelected},
            {label: 'Paste', action: pasteAtPlayhead},
            {label: 'Split at Playhead', action: () => splitAtFrame(getPlayheadFrame(), contextClip.id)},
            {label: 'Delete (Leave Gap)', action: () => deleteSelected(false)},
            {label: 'Ripple Delete', action: () => deleteSelected(true)},
            {label: contextClip.linkedGroupId ? 'Unlink Clips' : 'Link Selected', action: toggleLinkSelected},
            {label: contextClip.enabled ? 'Disable Clip' : 'Enable Clip', action: toggleEnableSelected},
          ].map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => {
                item.action();
                setContextMenu(null);
              }}
              className="flex w-full items-center px-3 py-1 text-left hover:bg-[#E64B3D] hover:text-white"
            >
              {item.label}
            </button>
          ))}
          <div className="my-1 h-px bg-[#0E0E10]" />
          <div className="px-3 py-0.5 text-[9.5px] text-[#85858C]">Speed</div>
          <div className="flex gap-1 px-2.5 pb-1">
            {[0.5, 1, 1.5, 2].map((sp) => (
              <button
                key={sp}
                type="button"
                onClick={() => {
                  setClipSpeed(selectedClipIds, sp);
                  setContextMenu(null);
                }}
                className={`rounded-[2px] px-1.5 py-0.5 text-[10px] ${
                  contextClip.speed === sp ? 'bg-[#E64B3D] text-white' : 'bg-[#1B1B1F] hover:bg-[#3A3A44]'
                }`}
              >
                {sp}x
              </button>
            ))}
          </div>
          <div className="px-3 py-0.5 text-[9.5px] text-[#85858C]">Clip Color</div>
          <div className="flex flex-wrap gap-1 px-2.5 pb-1">
            {CLIP_COLOR_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                title={preset.label}
                onClick={() => {
                  setClipColor(selectedClipIds, preset.hex);
                  setContextMenu(null);
                }}
                className="h-3.5 w-3.5 rounded-[2px] border border-[#0E0E10]"
                style={{backgroundColor: preset.hex || '#4A7BA6'}}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
