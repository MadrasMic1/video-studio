import {
  ArrowLeft,
  ArrowRight,
  Copy,
  Film,
  Layers,
  Link2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Scissors,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Type,
  Undo2,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {ChangeEvent, useEffect, useMemo, useRef, useState} from 'react';
import {
  EditorClip,
  EditorFilterPreset,
  EditorTransition,
  TextPosition,
} from '../../types/studio';
import {formatTimecode} from '../../utils/studioActions';

interface EditorWorkspaceProps {
  mediaBin: EditorClip[];
  timeline: EditorClip[];
  onTimelineChange: (next: EditorClip[]) => void;
  onAddMediaClip: (clip: EditorClip) => void;
  onSendToExport: () => void;
  onNotify: (title: string, description?: string) => void;
}

type LeftToolTab = 'media' | 'text' | 'adjust' | 'transitions';

const SPEED_OPTIONS = [0.25, 0.5, 0.75, 1, 1.5, 2];

const FILTER_PRESETS: {id: EditorFilterPreset; label: string; css: string}[] = [
  {id: 'normal', label: 'Normal', css: ''},
  {id: 'matte', label: 'Matte', css: 'contrast(0.92) saturate(0.84) brightness(1.03)'},
  {id: 'noir', label: 'Noir B&W', css: 'grayscale(1) contrast(1.28)'},
  {id: 'warm', label: 'Warm Film', css: 'sepia(0.28) saturate(1.18) contrast(1.05)'},
  {id: 'cool', label: 'Cool Steel', css: 'saturate(0.75) hue-rotate(12deg) contrast(1.08)'},
];

const TRANSITION_OPTIONS: {id: EditorTransition; label: string; note: string}[] = [
  {id: 'none', label: 'None', note: 'Hard cut between clips'},
  {id: 'fade', label: 'Fade', note: 'Smooth fade through obsidian'},
  {id: 'dissolve', label: 'Dissolve', note: 'Soft optical cross-dissolve'},
  {id: 'wipe', label: 'Wipe', note: 'Directional cinema wipe'},
];

export function getClipEffectiveDuration(clip: EditorClip): number {
  const raw = Math.max(0.4, clip.trimEnd - clip.trimStart);
  return Math.max(0.4, Number((raw / clip.speed).toFixed(2)));
}

export function buildClipCssFilter(clip: EditorClip): string {
  const preset = FILTER_PRESETS.find((f) => f.id === clip.filter)?.css ?? '';
  const base = `brightness(${clip.brightness}%) contrast(${clip.contrast}%) saturate(${clip.saturation}%)`;
  return preset ? `${base} ${preset}` : base;
}

export function EditorWorkspace({
  mediaBin,
  timeline,
  onTimelineChange,
  onAddMediaClip,
  onSendToExport,
  onNotify,
}: EditorWorkspaceProps) {
  const [toolTab, setToolTab] = useState<LeftToolTab>('media');
  const [selectedClipId, setSelectedClipId] = useState<string | null>(timeline[0]?.id ?? null);
  const [playhead, setPlayhead] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [undoStack, setUndoStack] = useState<EditorClip[][]>([]);
  const uploadRef = useRef<HTMLInputElement>(null);
  const rulerRef = useRef<HTMLDivElement>(null);
  const lastFrameRef = useRef<number | null>(null);

  // Compute cumulative timeline offsets
  const clipSegments = useMemo(() => {
    let cursor = 0;
    return timeline.map((clip) => {
      const dur = getClipEffectiveDuration(clip);
      const seg = {clip, start: cursor, end: cursor + dur, duration: dur};
      cursor += dur;
      return seg;
    });
  }, [timeline]);

  const totalDuration = useMemo(
    () => clipSegments.reduce((sum, s) => sum + s.duration, 0),
    [clipSegments],
  );

  // Keep selected clip valid
  useEffect(() => {
    if (timeline.length === 0) {
      setSelectedClipId(null);
      setPlayhead(0);
      setIsPlaying(false);
      return;
    }
    if (!selectedClipId || !timeline.some((c) => c.id === selectedClipId)) {
      setSelectedClipId(timeline[0].id);
    }
  }, [timeline, selectedClipId]);

  useEffect(() => {
    if (playhead > totalDuration) {
      setPlayhead(totalDuration);
    }
  }, [playhead, totalDuration]);

  // Playback loop honoring clip speeds & transitions
  useEffect(() => {
    if (!isPlaying || totalDuration <= 0) {
      lastFrameRef.current = null;
      return;
    }
    let rafId = 0;
    const step = (ts: number) => {
      if (lastFrameRef.current === null) lastFrameRef.current = ts;
      const delta = (ts - lastFrameRef.current) / 1000;
      lastFrameRef.current = ts;
      setPlayhead((prev) => {
        const next = prev + delta;
        if (next >= totalDuration) {
          return 0;
        }
        return next;
      });
      rafId = window.requestAnimationFrame(step);
    };
    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPlaying, totalDuration]);

  const activeSegment = useMemo(() => {
    if (clipSegments.length === 0) return null;
    return (
      clipSegments.find((s) => playhead >= s.start && playhead < s.end) ??
      clipSegments[clipSegments.length - 1]
    );
  }, [clipSegments, playhead]);

  const selectedClip = useMemo(
    () => timeline.find((c) => c.id === selectedClipId) ?? activeSegment?.clip ?? null,
    [timeline, selectedClipId, activeSegment],
  );

  const pushTimelineUpdate = (next: EditorClip[], saveUndo = true) => {
    if (saveUndo) {
      setUndoStack((prev) => [...prev.slice(-14), timeline]);
    }
    onTimelineChange(next);
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    onTimelineChange(previous);
    onNotify('Edit undone');
  };

  const updateClip = (id: string, patch: Partial<EditorClip>, saveUndo = false) => {
    const next = timeline.map((c) => (c.id === id ? {...c, ...patch} : c));
    pushTimelineUpdate(next, saveUndo);
  };

  const handleAppendToTimeline = (clip: EditorClip) => {
    const copy: EditorClip = {
      ...clip,
      id: `tl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
    };
    pushTimelineUpdate([...timeline, copy]);
    setSelectedClipId(copy.id);
    onNotify('Added to timeline', copy.title);
  };

  const handleLocalUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    const title = file.name.replace(/\.[^.]+$/, '') || 'Uploaded Clip';
    const newClip: EditorClip = {
      id: `up-${Date.now()}`,
      source: 'upload',
      title,
      src: url,
      aspectRatio: '16:9',
      baseDuration: 8,
      trimStart: 0,
      trimEnd: 8,
      speed: 1,
      volume: 80,
      brightness: 100,
      contrast: 100,
      saturation: 100,
      filter: 'normal',
      overlayText: '',
      overlayPosition: 'bottom',
      overlaySize: 22,
      transition: 'fade',
      createdAt: new Date().toISOString(),
    };
    onAddMediaClip(newClip);
    pushTimelineUpdate([...timeline, {...newClip, id: `tl-${Date.now()}`}]);
    onNotify('Clip uploaded', file.name);
    e.target.value = '';
  };

  const handleSplitAtPlayhead = () => {
    if (!activeSegment) return;
    const localTime = playhead - activeSegment.start;
    if (localTime < 0.3 || activeSegment.duration - localTime < 0.3) {
      onNotify('Move playhead inside clip', 'Place the needle away from clip edges to slice.');
      return;
    }
    const c = activeSegment.clip;
    const splitRaw = c.trimStart + localTime * c.speed;
    const partA: EditorClip = {
      ...c,
      id: `${c.id}-a-${Date.now()}`,
      title: `${c.title} (1)`,
      trimEnd: Number(splitRaw.toFixed(2)),
    };
    const partB: EditorClip = {
      ...c,
      id: `${c.id}-b-${Date.now()}`,
      title: `${c.title} (2)`,
      trimStart: Number(splitRaw.toFixed(2)),
    };
    const idx = timeline.findIndex((item) => item.id === c.id);
    const next = [...timeline];
    next.splice(idx, 1, partA, partB);
    pushTimelineUpdate(next);
    setSelectedClipId(partB.id);
    onNotify('Clip sliced', `Split into two clips at ${formatTimecode(playhead)}.`);
  };

  const handleCutDelete = () => {
    if (!selectedClip) return;
    const next = timeline.filter((c) => c.id !== selectedClip.id);
    pushTimelineUpdate(next);
    onNotify('Clip removed', selectedClip.title);
  };

  const handleDuplicate = () => {
    if (!selectedClip) return;
    const idx = timeline.findIndex((c) => c.id === selectedClip.id);
    const copy: EditorClip = {
      ...selectedClip,
      id: `dup-${Date.now()}`,
      title: `${selectedClip.title} Copy`,
    };
    const next = [...timeline];
    next.splice(idx + 1, 0, copy);
    pushTimelineUpdate(next);
    setSelectedClipId(copy.id);
    onNotify('Clip duplicated', copy.title);
  };

  const handleMergeWithNext = () => {
    if (!selectedClip) return;
    const idx = timeline.findIndex((c) => c.id === selectedClip.id);
    if (idx < 0 || idx >= timeline.length - 1) {
      onNotify('Select an earlier clip', 'Need a following clip to merge with.');
      return;
    }
    const nextClip = timeline[idx + 1];
    const combinedRawDur =
      (selectedClip.trimEnd - selectedClip.trimStart) +
      (nextClip.trimEnd - nextClip.trimStart);
    const merged: EditorClip = {
      ...selectedClip,
      id: `merged-${Date.now()}`,
      title: `${selectedClip.title} + ${nextClip.title}`.slice(0, 32),
      baseDuration: Number((selectedClip.trimStart + combinedRawDur).toFixed(2)),
      trimEnd: Number((selectedClip.trimStart + combinedRawDur).toFixed(2)),
      overlayText: selectedClip.overlayText || nextClip.overlayText,
    };
    const next = [...timeline];
    next.splice(idx, 2, merged);
    pushTimelineUpdate(next);
    setSelectedClipId(merged.id);
    onNotify('Clips merged', merged.title);
  };

  const handleReorder = (dir: -1 | 1) => {
    if (!selectedClip) return;
    const idx = timeline.findIndex((c) => c.id === selectedClip.id);
    const target = idx + dir;
    if (target < 0 || target >= timeline.length) return;
    const next = [...timeline];
    [next[idx], next[target]] = [next[target], next[idx]];
    pushTimelineUpdate(next);
  };

  const handleRulerSeek = (clientX: number) => {
    const rect = rulerRef.current?.getBoundingClientRect();
    if (!rect || totalDuration <= 0) return;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    setPlayhead(ratio * totalDuration);
  };

  // Compute subtle motion & transition styling during preview playback
  const activeLocalProgress = activeSegment
    ? (playhead - activeSegment.start) / Math.max(0.1, activeSegment.duration)
    : 0;

  let previewOpacity = 1;
  let previewClipPath: string | undefined;
  if (activeSegment && activeSegment.clip.transition !== 'none') {
    const edgeWindow = 0.14;
    if (activeLocalProgress < edgeWindow) {
      const f = activeLocalProgress / edgeWindow;
      if (activeSegment.clip.transition === 'wipe') {
        previewClipPath = `inset(0 ${Math.round((1 - f) * 100)}% 0 0)`;
      } else {
        previewOpacity = f;
      }
    }
  }

  const previewScale = isPlaying && activeSegment
    ? 1 + activeLocalProgress * 0.06 * activeSegment.clip.speed
    : 1;

  const progressPercent = totalDuration > 0 ? (playhead / totalDuration) * 100 : 0;

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[#09090B]">
      {/* Upper Workspace: Left Tool Rail + Center Monitor */}
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* Left Sidebar: Media / Text / Adjust / Transitions */}
        <aside className="flex shrink-0 flex-col border-b border-[#27272A] bg-[#121214] lg:w-[300px] lg:border-b-0 lg:border-r">
          {/* Tool Tabs */}
          <div className="grid grid-cols-4 border-b border-[#27272A] p-1.5">
            {(
              [
                {id: 'media', label: 'Media', icon: Film},
                {id: 'text', label: 'Text', icon: Type},
                {id: 'adjust', label: 'Adjust', icon: SlidersHorizontal},
                {id: 'transitions', label: 'FX', icon: Layers},
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              const active = toolTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setToolTab(t.id)}
                  className={`flex flex-col items-center justify-center gap-1 rounded-lg py-2 text-[10.5px] font-semibold transition-colors ${
                    active
                      ? 'bg-[#252529] text-white'
                      : 'text-[#71717A] hover:bg-[#1A1A1D] hover:text-[#D4D4D8]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" strokeWidth={1.85} />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          {/* Tool Content */}
          <div className="studio-scrollbar min-h-0 flex-1 overflow-y-auto p-3.5">
            {toolTab === 'media' && (
              <div className="space-y-3">
                <input
                  ref={uploadRef}
                  type="file"
                  accept="image/*,video/*"
                  className="hidden"
                  onChange={handleLocalUpload}
                />
                <button
                  type="button"
                  onClick={() => uploadRef.current?.click()}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-[#3F3F46] bg-[#1A1A1D] py-2.5 text-[12px] font-semibold text-[#F4F4F5] transition-colors hover:border-[#DDF900] hover:text-[#DDF900]"
                >
                  <Upload className="h-3.5 w-3.5" strokeWidth={2} />
                  Upload clip to editor
                </button>

                <div className="flex items-center justify-between pt-1">
                  <span className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-[#71717A]">
                    Generated Clips ({mediaBin.length})
                  </span>
                </div>

                {mediaBin.length === 0 ? (
                  <div className="rounded-xl border border-[#27272A] bg-[#1A1A1D] p-4 text-center">
                    <Sparkles className="mx-auto mb-2 h-5 w-5 text-[#71717A]" strokeWidth={1.5} />
                    <p className="text-[12px] font-medium text-[#A1A1AA]">
                      No generated videos yet
                    </p>
                    <p className="mt-1 text-[11px] text-[#71717A]">
                      Generate a video in Basic or Pro and it appears right here.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2.5">
                    {mediaBin.map((clip) => (
                      <button
                        key={clip.id}
                        type="button"
                        onClick={() => handleAppendToTimeline(clip)}
                        className="group relative overflow-hidden rounded-lg border border-[#27272A] bg-[#1A1A1D] text-left transition-colors hover:border-white/70"
                      >
                        <div className="relative aspect-video w-full overflow-hidden bg-black">
                          <img
                            src={clip.src}
                            alt={clip.title}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                          />
                          <span className="absolute left-1.5 top-1.5 rounded bg-black/75 px-1.5 py-0.5 font-mono text-[8.5px] font-bold uppercase text-[#DDF900]">
                            {clip.source}
                          </span>
                          <span className="absolute bottom-1 right-1 rounded bg-black/75 px-1 py-0.5 font-mono text-[9px] text-white">
                            {clip.baseDuration}s
                          </span>
                          <span className="absolute inset-0 flex items-center justify-center bg-black/45 opacity-0 transition-opacity group-hover:opacity-100">
                            <Plus className="h-5 w-5 text-[#DDF900]" strokeWidth={2.5} />
                          </span>
                        </div>
                        <p className="truncate px-2 py-1.5 text-[11px] font-medium text-[#E4E4E7]">
                          {clip.title}
                        </p>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {toolTab === 'text' && (
              <div className="space-y-4">
                {selectedClip ? (
                  <>
                    <div className="space-y-1.5">
                      <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#71717A]">
                        Overlay Text ({selectedClip.title})
                      </label>
                      <textarea
                        rows={3}
                        value={selectedClip.overlayText}
                        onChange={(e) =>
                          updateClip(selectedClip.id, {overlayText: e.target.value})
                        }
                        placeholder="Add title, subtitle, or hook..."
                        className="w-full resize-none rounded-lg border border-[#27272A] bg-[#1A1A1D] px-3 py-2 text-[12.5px] text-white placeholder-[#71717A] focus:border-white/50 focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <span className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#71717A]">
                        Position
                      </span>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(['top', 'center', 'bottom'] as TextPosition[]).map((pos) => (
                          <button
                            key={pos}
                            type="button"
                            onClick={() => updateClip(selectedClip.id, {overlayPosition: pos}, true)}
                            className={`rounded-lg py-1.5 text-[11.5px] font-semibold capitalize transition-colors ${
                              selectedClip.overlayPosition === pos
                                ? 'bg-white text-[#09090B]'
                                : 'border border-[#27272A] bg-[#1A1A1D] text-[#A1A1AA] hover:text-white'
                            }`}
                          >
                            {pos}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex justify-between text-[11px]">
                        <span className="font-semibold uppercase tracking-[0.08em] text-[#71717A]">
                          Text Size
                        </span>
                        <span className="font-mono text-white">{selectedClip.overlaySize}px</span>
                      </div>
                      <input
                        type="range"
                        min={14}
                        max={48}
                        value={selectedClip.overlaySize}
                        onChange={(e) =>
                          updateClip(selectedClip.id, {overlaySize: Number(e.target.value)})
                        }
                        className="w-full accent-[#DDF900]"
                      />
                    </div>
                  </>
                ) : (
                  <p className="text-[12px] text-[#71717A]">
                    Select a clip on the timeline to add text overlays.
                  </p>
                )}
              </div>
            )}

            {toolTab === 'adjust' && (
              <div className="space-y-4">
                {selectedClip ? (
                  <>
                    <div className="space-y-1.5">
                      <span className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#71717A]">
                        Filter Preset
                      </span>
                      <div className="grid grid-cols-2 gap-1.5">
                        {FILTER_PRESETS.map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => updateClip(selectedClip.id, {filter: preset.id}, true)}
                            className={`rounded-lg px-2.5 py-1.5 text-[11.5px] font-semibold transition-colors ${
                              selectedClip.filter === preset.id
                                ? 'bg-white text-[#09090B]'
                                : 'border border-[#27272A] bg-[#1A1A1D] text-[#A1A1AA] hover:text-white'
                            }`}
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {(
                      [
                        {key: 'brightness', label: 'Brightness', min: 50, max: 150, suffix: '%'},
                        {key: 'contrast', label: 'Contrast', min: 50, max: 150, suffix: '%'},
                        {key: 'saturation', label: 'Saturation', min: 0, max: 200, suffix: '%'},
                        {key: 'volume', label: 'Clip Volume', min: 0, max: 100, suffix: '%'},
                      ] as const
                    ).map((ctrl) => (
                      <div key={ctrl.key} className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-[#A1A1AA]">{ctrl.label}</span>
                          <span className="font-mono font-semibold text-white">
                            {selectedClip[ctrl.key]}
                            {ctrl.suffix}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={ctrl.min}
                          max={ctrl.max}
                          value={selectedClip[ctrl.key]}
                          onChange={(e) =>
                            updateClip(selectedClip.id, {[ctrl.key]: Number(e.target.value)})
                          }
                          className="w-full accent-[#DDF900]"
                        />
                      </div>
                    ))}

                    <div className="space-y-1 border-t border-[#27272A] pt-3">
                      <span className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#71717A]">
                        Trim Range
                      </span>
                      <div className="flex justify-between font-mono text-[10.5px] text-[#A1A1AA]">
                        <span>In: {selectedClip.trimStart.toFixed(1)}s</span>
                        <span>Out: {selectedClip.trimEnd.toFixed(1)}s</span>
                      </div>
                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <input
                          type="range"
                          min={0}
                          max={Math.max(0.5, selectedClip.trimEnd - 0.5)}
                          step={0.2}
                          value={selectedClip.trimStart}
                          onChange={(e) =>
                            updateClip(selectedClip.id, {trimStart: Number(e.target.value)})
                          }
                          className="w-full accent-[#DDF900]"
                        />
                        <input
                          type="range"
                          min={Math.min(selectedClip.baseDuration, selectedClip.trimStart + 0.5)}
                          max={selectedClip.baseDuration}
                          step={0.2}
                          value={selectedClip.trimEnd}
                          onChange={(e) =>
                            updateClip(selectedClip.id, {trimEnd: Number(e.target.value)})
                          }
                          className="w-full accent-[#DDF900]"
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        updateClip(
                          selectedClip.id,
                          {
                            brightness: 100,
                            contrast: 100,
                            saturation: 100,
                            volume: 80,
                            filter: 'normal',
                          },
                          true,
                        )
                      }
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#27272A] bg-[#1A1A1D] py-1.5 text-[11.5px] font-medium text-[#A1A1AA] hover:text-white"
                    >
                      <RotateCcw className="h-3 w-3" strokeWidth={1.85} />
                      Reset adjustments
                    </button>
                  </>
                ) : (
                  <p className="text-[12px] text-[#71717A]">
                    Select a clip on the timeline to adjust color and volume.
                  </p>
                )}
              </div>
            )}

            {toolTab === 'transitions' && (
              <div className="space-y-2.5">
                {selectedClip ? (
                  TRANSITION_OPTIONS.map((tr) => {
                    const active = selectedClip.transition === tr.id;
                    return (
                      <button
                        key={tr.id}
                        type="button"
                        onClick={() => updateClip(selectedClip.id, {transition: tr.id}, true)}
                        className={`w-full rounded-xl border p-3 text-left transition-colors ${
                          active
                            ? 'border-white bg-[#252529]'
                            : 'border-[#27272A] bg-[#1A1A1D] hover:border-[#3F3F46]'
                        }`}
                      >
                        <p className="text-[12.5px] font-semibold text-white">{tr.label}</p>
                        <p className="mt-0.5 text-[11px] text-[#71717A]">{tr.note}</p>
                      </button>
                    );
                  })
                ) : (
                  <p className="text-[12px] text-[#71717A]">
                    Select a clip on the timeline to apply a transition.
                  </p>
                )}
              </div>
            )}
          </div>
        </aside>

        {/* Center Live Monitor */}
        <section className="flex min-w-0 flex-1 flex-col items-center justify-center gap-4 p-4 sm:p-6">
          <div className="relative flex aspect-video w-full max-w-[780px] items-center justify-center overflow-hidden rounded-2xl border border-[#27272A] bg-[#111113] shadow-2xl">
            {activeSegment ? (
              <>
                <img
                  src={activeSegment.clip.src}
                  alt={activeSegment.clip.title}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover transition-transform duration-100"
                  style={{
                    filter: buildClipCssFilter(activeSegment.clip),
                    opacity: previewOpacity,
                    clipPath: previewClipPath,
                    transform: `scale(${previewScale})`,
                  }}
                />

                {/* Live text overlay */}
                {activeSegment.clip.overlayText.trim() && (
                  <div
                    className={`pointer-events-none absolute inset-x-6 flex justify-center text-center ${
                      activeSegment.clip.overlayPosition === 'top'
                        ? 'top-6'
                        : activeSegment.clip.overlayPosition === 'center'
                          ? 'top-1/2 -translate-y-1/2'
                          : 'bottom-6'
                    }`}
                  >
                    <span
                      className="max-w-full rounded-lg bg-black/55 px-3.5 py-1.5 font-bold tracking-[-0.01em] text-white backdrop-blur-sm"
                      style={{fontSize: `${activeSegment.clip.overlaySize}px`}}
                    >
                      {activeSegment.clip.overlayText}
                    </span>
                  </div>
                )}

                {/* Minimal top-left active clip badge */}
                <div className="absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-black/65 px-2.5 py-1 font-mono text-[10px] font-semibold text-white backdrop-blur-sm">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#DDF900]" />
                  <span>{activeSegment.clip.title}</span>
                  {activeSegment.clip.speed !== 1 && (
                    <span className="text-[#DDF900]">{activeSegment.clip.speed}x</span>
                  )}
                </div>
              </>
            ) : (
              <div className="flex flex-col items-center gap-2 text-center">
                <Film className="h-8 w-8 text-[#3F3F46]" strokeWidth={1.5} />
                <p className="text-[13px] font-semibold text-[#A1A1AA]">
                  Timeline is empty
                </p>
                <p className="max-w-xs text-[12px] text-[#71717A]">
                  Generate clips in Basic or Pro, or upload a clip on the left to start editing.
                </p>
              </div>
            )}
          </div>

          {/* Transport Bar */}
          <div className="flex w-full max-w-[780px] flex-wrap items-center justify-between gap-3 rounded-xl border border-[#27272A] bg-[#121214] px-4 py-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPlayhead(0)}
                aria-label="Jump to start"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#A1A1AA] hover:bg-[#1A1A1D] hover:text-white"
              >
                <SkipBack className="h-4 w-4" strokeWidth={1.75} />
              </button>
              <button
                type="button"
                onClick={() => setIsPlaying((prev) => !prev)}
                disabled={totalDuration <= 0}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-[#09090B] transition-colors hover:bg-[#E4E4E7] disabled:opacity-40"
              >
                {isPlaying ? (
                  <Pause className="h-4 w-4 fill-current" strokeWidth={1.75} />
                ) : (
                  <Play className="ml-0.5 h-4 w-4 fill-current" strokeWidth={1.75} />
                )}
              </button>
              <button
                type="button"
                onClick={() => setPlayhead(totalDuration)}
                aria-label="Jump to end"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#A1A1AA] hover:bg-[#1A1A1D] hover:text-white"
              >
                <SkipForward className="h-4 w-4" strokeWidth={1.75} />
              </button>
              <span className="ml-1 font-mono text-[12px] tabular-nums text-[#F4F4F5]">
                {formatTimecode(playhead)}{' '}
                <span className="text-[#71717A]">/ {formatTimecode(totalDuration)}</span>
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsMuted((prev) => !prev)}
                aria-label={isMuted ? 'Unmute' : 'Mute'}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#A1A1AA] hover:bg-[#1A1A1D] hover:text-white"
              >
                {isMuted ? (
                  <VolumeX className="h-4 w-4" strokeWidth={1.75} />
                ) : (
                  <Volume2 className="h-4 w-4" strokeWidth={1.75} />
                )}
              </button>
              <button
                type="button"
                onClick={onSendToExport}
                disabled={timeline.length === 0}
                className="rounded-lg bg-[#DDF900] px-4 py-1.5 text-[12px] font-bold text-[#09090B] transition-colors hover:bg-[#CBE600] disabled:opacity-40"
              >
                Send to Export
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Bottom Multi-Tool Editing Timeline */}
      <div className="shrink-0 border-t border-[#27272A] bg-[#121214]">
        {/* Toolbar: Split, Cut, Duplicate, Merge, Reorder, Slow-Mo Speed, Undo */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#27272A] px-4 py-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleSplitAtPlayhead}
              disabled={!activeSegment}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#27272A] bg-[#1A1A1D] px-2.5 py-1.5 text-[11.5px] font-semibold text-[#F4F4F5] transition-colors hover:border-white/60 disabled:opacity-40"
            >
              <Scissors className="h-3.5 w-3.5" strokeWidth={1.85} />
              Split / Slice
            </button>
            <button
              type="button"
              onClick={handleCutDelete}
              disabled={!selectedClip}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#27272A] bg-[#1A1A1D] px-2.5 py-1.5 text-[11.5px] font-semibold text-[#F4F4F5] transition-colors hover:border-white/60 disabled:opacity-40"
            >
              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.85} />
              Cut
            </button>
            <button
              type="button"
              onClick={handleDuplicate}
              disabled={!selectedClip}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#27272A] bg-[#1A1A1D] px-2.5 py-1.5 text-[11.5px] font-semibold text-[#F4F4F5] transition-colors hover:border-white/60 disabled:opacity-40"
            >
              <Copy className="h-3.5 w-3.5" strokeWidth={1.85} />
              Duplicate
            </button>
            <button
              type="button"
              onClick={handleMergeWithNext}
              disabled={!selectedClip || timeline.length < 2}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#27272A] bg-[#1A1A1D] px-2.5 py-1.5 text-[11.5px] font-semibold text-[#F4F4F5] transition-colors hover:border-white/60 disabled:opacity-40"
            >
              <Link2 className="h-3.5 w-3.5" strokeWidth={1.85} />
              Merge Next
            </button>

            <div className="mx-1 hidden h-4 w-px bg-[#27272A] sm:block" />

            <button
              type="button"
              onClick={() => handleReorder(-1)}
              disabled={!selectedClip}
              aria-label="Move clip left"
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#27272A] bg-[#1A1A1D] text-[#A1A1AA] hover:text-white disabled:opacity-40"
            >
              <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.85} />
            </button>
            <button
              type="button"
              onClick={() => handleReorder(1)}
              disabled={!selectedClip}
              aria-label="Move clip right"
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#27272A] bg-[#1A1A1D] text-[#A1A1AA] hover:text-white disabled:opacity-40"
            >
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.85} />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#71717A]">
              Speed / Slow-Mo
            </span>
            {SPEED_OPTIONS.map((sp) => {
              const active = selectedClip?.speed === sp;
              return (
                <button
                  key={sp}
                  type="button"
                  disabled={!selectedClip}
                  onClick={() =>
                    selectedClip && updateClip(selectedClip.id, {speed: sp}, true)
                  }
                  className={`rounded-full px-2.5 py-1 font-mono text-[10.5px] font-semibold tabular-nums transition-colors disabled:opacity-40 ${
                    active
                      ? 'bg-white text-[#09090B]'
                      : 'border border-[#27272A] bg-[#1A1A1D] text-[#A1A1AA] hover:text-white'
                  }`}
                >
                  {sp}x
                </button>
              );
            })}

            <button
              type="button"
              onClick={handleUndo}
              disabled={undoStack.length === 0}
              className="ml-2 inline-flex items-center gap-1 rounded-lg border border-[#27272A] bg-[#1A1A1D] px-2.5 py-1 text-[11px] font-medium text-[#A1A1AA] hover:text-white disabled:opacity-35"
            >
              <Undo2 className="h-3 w-3" strokeWidth={1.85} />
              Undo
            </button>
          </div>
        </div>

        {/* Ruler + Tracks */}
        <div className="relative px-4 pb-4 pt-2">
          {/* Interactive Ruler */}
          <div
            ref={rulerRef}
            onClick={(e) => handleRulerSeek(e.clientX)}
            className="relative mb-2 h-5 w-full cursor-pointer select-none border-b border-[#27272A]"
          >
            {[0, 0.25, 0.5, 0.75, 1].map((frac) => (
              <span
                key={frac}
                className="absolute top-0 font-mono text-[9.5px] tabular-nums text-[#71717A]"
                style={{
                  left: `${frac * 100}%`,
                  transform:
                    frac === 0
                      ? 'translateX(0)'
                      : frac === 1
                        ? 'translateX(-100%)'
                        : 'translateX(-50%)',
                }}
              >
                {formatTimecode(totalDuration * frac)}
              </span>
            ))}

            {/* Acid-lime playhead marker */}
            <div
              className="pointer-events-none absolute top-0 z-30 h-[118px] w-[2px] -translate-x-1/2 bg-[#DDF900]"
              style={{left: `${progressPercent}%`}}
            >
              <span className="block h-2.5 w-2.5 -translate-x-[4px] rounded-full bg-[#DDF900]" />
            </div>
          </div>

          {/* Video Track */}
          <div className="flex h-[54px] w-full gap-1 overflow-hidden rounded-lg bg-[#09090B] p-1">
            {clipSegments.length === 0 ? (
              <div className="flex flex-1 items-center justify-center text-[11px] text-[#52525B]">
                Add clips from the Media bin to build your sequence
              </div>
            ) : (
              clipSegments.map((seg) => {
                const widthPct = totalDuration > 0 ? (seg.duration / totalDuration) * 100 : 100;
                const isSelected = seg.clip.id === selectedClipId;
                return (
                  <button
                    key={seg.clip.id}
                    type="button"
                    onClick={() => {
                      setSelectedClipId(seg.clip.id);
                      setPlayhead(seg.start);
                    }}
                    style={{width: `${widthPct}%`}}
                    className={`group relative flex h-full min-w-[44px] items-center overflow-hidden rounded-md text-left transition-all ${
                      isSelected
                        ? 'ring-2 ring-[#DDF900]'
                        : 'border border-[#27272A] hover:border-white/60'
                    }`}
                  >
                    <img
                      src={seg.clip.src}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover opacity-55"
                      style={{filter: buildClipCssFilter(seg.clip)}}
                    />
                    <div className="absolute inset-0 bg-gradient-to-r from-black/75 via-black/35 to-black/75" />
                    <div className="absolute inset-x-2 flex items-center justify-between gap-1 text-white">
                      <span className="truncate text-[10.5px] font-semibold">
                        {seg.clip.title}
                      </span>
                      <span className="shrink-0 font-mono text-[9.5px] tabular-nums text-[#DDF900]">
                        {seg.duration.toFixed(1)}s
                        {seg.clip.speed !== 1 ? ` · ${seg.clip.speed}x` : ''}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Text Overlay + Audio Track Strip */}
          <div className="mt-1.5 flex h-5 w-full gap-1 overflow-hidden rounded bg-[#09090B] px-1 py-0.5">
            {clipSegments.map((seg) => {
              const widthPct = totalDuration > 0 ? (seg.duration / totalDuration) * 100 : 100;
              return (
                <div
                  key={`fx-${seg.clip.id}`}
                  style={{width: `${widthPct}%`}}
                  className={`flex h-full items-center truncate rounded px-2 font-mono text-[9px] ${
                    seg.clip.overlayText.trim()
                      ? 'bg-[#27272A] text-white'
                      : 'bg-[#161619] text-[#52525B]'
                  }`}
                >
                  {seg.clip.overlayText.trim()
                    ? `T: ${seg.clip.overlayText}`
                    : `Audio ${seg.clip.volume}%`}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
