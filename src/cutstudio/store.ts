import {create} from 'zustand';
import {
  deleteClipsLeaveGap,
  expandLinkedClipIds,
  getClipEnd,
  getEditPoints,
  getTimelineDurationFrames,
  insertClips,
  overwriteClips,
  rippleDeleteClips,
  rollEditCutPoint,
  splitClipsAtFrame,
  trimClipEdge,
  upsertTransitionAtCut,
} from './operations';
import {makeId} from './timecode';
import {
  Clip,
  DEFAULT_COMPOSITE,
  DEFAULT_CROP,
  DEFAULT_FPS,
  DEFAULT_TRANSFORM,
  EffectInstance,
  EffectType,
  Flag,
  InspectorTab,
  Marker,
  MediaBin,
  MediaItem,
  PanelSizes,
  PanelVisibility,
  ProjectSnapshot,
  ToolMode,
  Track,
  TrackKind,
  Transition,
  TransitionType,
} from './types';

// --- Lightweight Playhead Pub/Sub (avoids re-rendering all clips on every frame) ---
type PlayheadListener = (frame: number) => void;
let currentPlayheadFrame = 0;
const playheadListeners = new Set<PlayheadListener>();

export function getPlayheadFrame(): number {
  return currentPlayheadFrame;
}

export function setPlayheadFrameImmediate(frame: number): void {
  const clamped = Math.max(0, Math.round(frame));
  if (clamped === currentPlayheadFrame) return;
  currentPlayheadFrame = clamped;
  for (const listener of playheadListeners) {
    listener(clamped);
  }
}

export function subscribePlayhead(listener: PlayheadListener): () => void {
  playheadListeners.add(listener);
  return () => {
    playheadListeners.delete(listener);
  };
}

function createInitialTracks(): Track[] {
  return [
    {
      id: 'track-v2',
      name: 'V2',
      kind: 'video',
      order: 1,
      height: 58,
      locked: false,
      autoSelect: true,
      enabled: true,
      solo: false,
      muted: false,
      volumeDb: 0,
      pan: 0,
    },
    {
      id: 'track-v1',
      name: 'V1',
      kind: 'video',
      order: 0,
      height: 64,
      locked: false,
      autoSelect: true,
      enabled: true,
      solo: false,
      muted: false,
      volumeDb: 0,
      pan: 0,
    },
    {
      id: 'track-a1',
      name: 'A1',
      kind: 'audio',
      order: 0,
      height: 58,
      locked: false,
      autoSelect: true,
      enabled: true,
      solo: false,
      muted: false,
      volumeDb: 0,
      pan: 0,
    },
    {
      id: 'track-a2',
      name: 'A2',
      kind: 'audio',
      order: 1,
      height: 54,
      locked: false,
      autoSelect: true,
      enabled: true,
      solo: false,
      muted: false,
      volumeDb: 0,
      pan: 0,
    },
  ];
}

function snapshotFromState(s: CutStudioState): ProjectSnapshot {
  return {
    tracks: s.tracks.map((t) => ({...t})),
    clips: s.clips.map((c) => ({
      ...c,
      transform: {...c.transform},
      crop: {...c.crop},
      composite: {...c.composite},
      effects: c.effects.map((e) => ({...e, params: {...e.params}})),
      titleConfig: c.titleConfig ? {...c.titleConfig} : undefined,
      generatorConfig: c.generatorConfig ? {...c.generatorConfig} : undefined,
    })),
    transitions: s.transitions.map((t) => ({...t})),
    markers: s.markers.map((m) => ({...m})),
    flags: s.flags.map((f) => ({...f})),
  };
}

function defaultEffectInstance(type: EffectType): EffectInstance {
  switch (type) {
    case 'blur':
      return {id: makeId('fx'), type, name: 'Blur', enabled: true, params: {amount: 6}};
    case 'brightness-contrast':
      return {
        id: makeId('fx'),
        type,
        name: 'Brightness/Contrast',
        enabled: true,
        params: {brightness: 10, contrast: 15},
      };
    case 'saturation':
      return {
        id: makeId('fx'),
        type,
        name: 'Saturation',
        enabled: true,
        params: {amount: 35},
      };
    case 'black-and-white':
      return {
        id: makeId('fx'),
        type,
        name: 'Black & White',
        enabled: true,
        params: {intensity: 100},
      };
  }
}

export interface CutStudioState {
  projectName: string;
  fps: number;
  edited: boolean;
  toastMessage: string | null;

  // Layout
  panels: PanelVisibility;
  panelSizes: PanelSizes;
  singleViewerMode: boolean;

  // Media Pool
  bins: MediaBin[];
  activeBinId: string;
  mediaItems: MediaItem[];
  mediaSearch: string;
  mediaSortBy: 'name' | 'kind' | 'duration';
  mediaViewMode: 'grid' | 'list';

  // Source Viewer
  sourceMediaId: string | null;
  sourceInFrame: number | null;
  sourceOutFrame: number | null;
  sourcePlayheadFrame: number;
  sourceZoom: 'fit' | 0.5 | 1;
  timelineZoom: 'fit' | 0.5 | 1;

  // Timeline
  tracks: Track[];
  clips: Clip[];
  transitions: Transition[];
  markers: Marker[];
  flags: Flag[];
  selectedClipIds: string[];
  selectedTransitionId: string | null;
  toolMode: ToolMode;
  snapping: boolean;
  linkedSelection: boolean;
  positionLock: boolean;
  pixelsPerFrame: number;
  scrollLeft: number;
  inspectorTab: InspectorTab;

  // Playback & Master Audio
  isPlaying: boolean;
  playbackRate: number; // -4..4
  loopPlayback: boolean;
  masterVolumeDb: number;
  masterMuted: boolean;

  // Undo / Redo & Clipboard
  undoStack: ProjectSnapshot[];
  redoStack: ProjectSnapshot[];
  pendingSnapshot: ProjectSnapshot | null;
  clipboardClips: Clip[];

  // Actions
  setToast: (msg: string | null) => void;
  setProjectName: (name: string) => void;
  togglePanel: (panel: keyof PanelVisibility) => void;
  setPanelSizes: (patch: Partial<PanelSizes>) => void;
  toggleSingleViewerMode: () => void;

  // Media Pool Actions
  addBin: (name: string, parentId?: string | null) => void;
  renameBin: (id: string, name: string) => void;
  deleteBin: (id: string) => void;
  setActiveBin: (id: string) => void;
  addMediaItems: (items: MediaItem[]) => void;
  removeMediaItem: (id: string) => void;
  setMediaSearch: (q: string) => void;
  setMediaSortBy: (sort: 'name' | 'kind' | 'duration') => void;
  setMediaViewMode: (mode: 'grid' | 'list') => void;

  // Source Viewer Actions
  openInSourceViewer: (mediaId: string) => void;
  setSourcePlayhead: (frame: number) => void;
  setSourceIn: (frame: number | null) => void;
  setSourceOut: (frame: number | null) => void;
  setSourceZoom: (zoom: 'fit' | 0.5 | 1) => void;
  setTimelineZoom: (zoom: 'fit' | 0.5 | 1) => void;

  // Selection / Tool Actions
  setToolMode: (mode: ToolMode) => void;
  toggleSnapping: () => void;
  toggleLinkedSelection: () => void;
  togglePositionLock: () => void;
  setPixelsPerFrame: (ppf: number) => void;
  setScrollLeft: (x: number) => void;
  setInspectorTab: (tab: InspectorTab) => void;
  selectClips: (ids: string[], append?: boolean) => void;
  selectTransition: (id: string | null) => void;
  selectAllClips: () => void;
  clearSelection: () => void;

  // Playback Actions
  setIsPlaying: (playing: boolean, rate?: number) => void;
  toggleLoop: () => void;
  setMasterVolumeDb: (db: number) => void;
  toggleMasterMute: () => void;

  // History Transactions
  beginTransaction: () => void;
  commitTransaction: () => void;
  cancelTransaction: () => void;
  undo: () => void;
  redo: () => void;

  // Track Actions
  addTrack: (kind: TrackKind) => void;
  deleteTrack: (trackId: string) => void;
  renameTrack: (trackId: string, name: string) => void;
  resizeTrack: (trackId: string, height: number) => void;
  updateTrack: (trackId: string, patch: Partial<Track>) => void;

  // Clip / Timeline Editing Actions
  placeMediaOnTimeline: (
    mediaId: string,
    trackId: string | null,
    startFrame: number,
    options?: {mode?: 'overwrite' | 'insert'; sourceIn?: number; sourceOut?: number},
  ) => void;
  insertTitleOrGenerator: (
    kind: 'title' | 'generator',
    variant: 'text' | 'lower-third' | 'solid-color',
    trackId: string | null,
    startFrame: number,
  ) => void;
  replaceSelectedClipWithSource: () => void;
  moveSelectedClipsLive: (
    initialClips: Clip[],
    deltaFrames: number,
    trackOffset?: {targetTrackId: string; anchorClipId: string},
  ) => void;
  trimClipLive: (
    initialClips: Clip[],
    clipId: string,
    edge: 'left' | 'right',
    deltaFrames: number,
    ripple?: boolean,
  ) => void;
  rollEditLive: (
    initialClips: Clip[],
    leftClipId: string,
    rightClipId: string,
    deltaFrames: number,
  ) => void;
  splitAtFrame: (frame?: number, targetClipId?: string) => void;
  deleteSelected: (ripple: boolean) => void;
  toggleEnableSelected: () => void;
  toggleLinkSelected: () => void;
  setClipSpeed: (clipIds: string[], speed: number) => void;
  setClipColor: (clipIds: string[], hex: string) => void;
  updateClip: (clipId: string, patch: Partial<Clip>, recordUndo?: boolean) => void;
  updateClipFade: (clipId: string, edge: 'in' | 'out', frames: number) => void;
  addEffectToClip: (clipId: string, type: EffectType) => void;
  updateEffectOnClip: (
    clipId: string,
    effectId: string,
    patch: Partial<EffectInstance>,
    recordUndo?: boolean,
  ) => void;
  removeEffectFromClip: (clipId: string, effectId: string) => void;

  // Transitions / Markers / Flags
  addTransition: (
    trackId: string,
    cutFrame: number,
    type: TransitionType,
    durationFrames?: number,
  ) => void;
  addDefaultTransitionAtPlayhead: () => void;
  updateTransition: (id: string, patch: Partial<Transition>, recordUndo?: boolean) => void;
  removeTransition: (id: string) => void;
  addMarker: (frame?: number, note?: string) => void;
  deleteMarker: (id: string) => void;
  addFlagToSelected: () => void;

  // Clipboard
  copySelected: () => void;
  cutSelected: () => void;
  pasteAtPlayhead: () => void;

  // Project
  jumpToEditPoint: (direction: -1 | 1) => void;
  loadDemoData: (data: {
    mediaItems: MediaItem[];
    clips: Clip[];
    transitions: Transition[];
  }) => void;
  resetProject: () => void;
}

export const useCutStudioStore = create<CutStudioState>((set, get) => ({
  projectName: 'Untitled Project',
  fps: DEFAULT_FPS,
  edited: false,
  toastMessage: null,

  panels: {
    mediaPool: true,
    effects: true,
    index: false,
    soundLibrary: false,
    mixer: false,
    metadata: false,
    inspector: true,
  },
  panelSizes: {
    leftWidth: 270,
    mediaPoolRatio: 0.56,
    inspectorWidth: 320,
    upperHeightRatio: 0.5,
    mixerWidth: 240,
  },
  singleViewerMode: false,

  bins: [{id: 'bin-master', name: 'Master', parentId: null}],
  activeBinId: 'bin-master',
  mediaItems: [],
  mediaSearch: '',
  mediaSortBy: 'name',
  mediaViewMode: 'grid',

  sourceMediaId: null,
  sourceInFrame: null,
  sourceOutFrame: null,
  sourcePlayheadFrame: 0,
  sourceZoom: 'fit',
  timelineZoom: 'fit',

  tracks: createInitialTracks(),
  clips: [],
  transitions: [],
  markers: [],
  flags: [],
  selectedClipIds: [],
  selectedTransitionId: null,
  toolMode: 'select',
  snapping: true,
  linkedSelection: true,
  positionLock: false,
  pixelsPerFrame: 2.5,
  scrollLeft: 0,
  inspectorTab: 'video',

  isPlaying: false,
  playbackRate: 1,
  loopPlayback: false,
  masterVolumeDb: 0,
  masterMuted: false,

  undoStack: [],
  redoStack: [],
  pendingSnapshot: null,
  clipboardClips: [],

  setToast: (toastMessage) => set({toastMessage}),
  setProjectName: (projectName) => set({projectName, edited: true}),
  togglePanel: (panel) =>
    set((s) => ({panels: {...s.panels, [panel]: !s.panels[panel]}})),
  setPanelSizes: (patch) =>
    set((s) => ({panelSizes: {...s.panelSizes, ...patch}})),
  toggleSingleViewerMode: () =>
    set((s) => ({singleViewerMode: !s.singleViewerMode})),

  addBin: (name, parentId = null) =>
    set((s) => {
      const bin: MediaBin = {id: makeId('bin'), name: name.trim() || 'New Bin', parentId};
      return {bins: [...s.bins, bin], activeBinId: bin.id, edited: true};
    }),
  renameBin: (id, name) =>
    set((s) => ({
      bins: s.bins.map((b) => (b.id === id ? {...b, name: name.trim() || b.name} : b)),
      edited: true,
    })),
  deleteBin: (id) =>
    set((s) => {
      if (id === 'bin-master') return s;
      return {
        bins: s.bins.filter((b) => b.id !== id),
        mediaItems: s.mediaItems.map((m) => (m.binId === id ? {...m, binId: 'bin-master'} : m)),
        activeBinId: s.activeBinId === id ? 'bin-master' : s.activeBinId,
      };
    }),
  setActiveBin: (activeBinId) => set({activeBinId}),
  addMediaItems: (items) =>
    set((s) => ({
      mediaItems: [...s.mediaItems, ...items],
      sourceMediaId: s.sourceMediaId ?? items[0]?.id ?? null,
      edited: true,
    })),
  removeMediaItem: (id) =>
    set((s) => ({
      mediaItems: s.mediaItems.filter((m) => m.id !== id),
      sourceMediaId: s.sourceMediaId === id ? null : s.sourceMediaId,
    })),
  setMediaSearch: (mediaSearch) => set({mediaSearch}),
  setMediaSortBy: (mediaSortBy) => set({mediaSortBy}),
  setMediaViewMode: (mediaViewMode) => set({mediaViewMode}),

  openInSourceViewer: (mediaId) =>
    set({
      sourceMediaId: mediaId,
      sourceInFrame: null,
      sourceOutFrame: null,
      sourcePlayheadFrame: 0,
      singleViewerMode: false,
    }),
  setSourcePlayhead: (sourcePlayheadFrame) =>
    set({sourcePlayheadFrame: Math.max(0, Math.round(sourcePlayheadFrame))}),
  setSourceIn: (sourceInFrame) =>
    set({sourceInFrame: sourceInFrame === null ? null : Math.max(0, Math.round(sourceInFrame))}),
  setSourceOut: (sourceOutFrame) =>
    set({sourceOutFrame: sourceOutFrame === null ? null : Math.max(0, Math.round(sourceOutFrame))}),
  setSourceZoom: (sourceZoom) => set({sourceZoom}),
  setTimelineZoom: (timelineZoom) => set({timelineZoom}),

  setToolMode: (toolMode) => set({toolMode}),
  toggleSnapping: () => set((s) => ({snapping: !s.snapping})),
  toggleLinkedSelection: () => set((s) => ({linkedSelection: !s.linkedSelection})),
  togglePositionLock: () => set((s) => ({positionLock: !s.positionLock})),
  setPixelsPerFrame: (ppf) =>
    set({pixelsPerFrame: Math.max(0.2, Math.min(24, ppf))}),
  setScrollLeft: (scrollLeft) => set({scrollLeft: Math.max(0, scrollLeft)}),
  setInspectorTab: (inspectorTab) => set({inspectorTab}),

  selectClips: (ids, append = false) =>
    set((s) => {
      const expanded = expandLinkedClipIds(s.clips, ids, s.linkedSelection);
      if (append) {
        const setIds = new Set(s.selectedClipIds);
        for (const id of ids) {
          const group = expandLinkedClipIds(s.clips, [id], s.linkedSelection);
          const already = setIds.has(id);
          for (const g of group) {
            if (already) setIds.delete(g);
            else setIds.add(g);
          }
        }
        return {selectedClipIds: Array.from(setIds), selectedTransitionId: null};
      }
      const firstClip = s.clips.find((c) => c.id === expanded[0]);
      return {
        selectedClipIds: expanded,
        selectedTransitionId: null,
        inspectorTab:
          firstClip?.kind === 'audio'
            ? 'audio'
            : firstClip?.kind === 'image'
              ? 'video'
              : s.inspectorTab === 'transition'
                ? 'video'
                : s.inspectorTab,
      };
    }),
  selectTransition: (id) =>
    set({
      selectedTransitionId: id,
      selectedClipIds: [],
      inspectorTab: id ? 'transition' : 'video',
    }),
  selectAllClips: () =>
    set((s) => ({
      selectedClipIds: s.clips.map((c) => c.id),
      selectedTransitionId: null,
    })),
  clearSelection: () => set({selectedClipIds: [], selectedTransitionId: null}),

  setIsPlaying: (isPlaying, rate) =>
    set((s) => ({
      isPlaying,
      playbackRate: typeof rate === 'number' ? rate : s.playbackRate,
    })),
  toggleLoop: () => set((s) => ({loopPlayback: !s.loopPlayback})),
  setMasterVolumeDb: (masterVolumeDb) =>
    set({masterVolumeDb: Math.max(-48, Math.min(12, masterVolumeDb))}),
  toggleMasterMute: () => set((s) => ({masterMuted: !s.masterMuted})),

  beginTransaction: () =>
    set((s) => ({pendingSnapshot: s.pendingSnapshot ?? snapshotFromState(s)})),
  commitTransaction: () =>
    set((s) => {
      if (!s.pendingSnapshot) return s;
      return {
        undoStack: [...s.undoStack.slice(-79), s.pendingSnapshot],
        redoStack: [],
        pendingSnapshot: null,
        edited: true,
      };
    }),
  cancelTransaction: () =>
    set((s) => {
      if (!s.pendingSnapshot) return s;
      return {...s.pendingSnapshot, pendingSnapshot: null};
    }),
  undo: () =>
    set((s) => {
      if (s.undoStack.length === 0) return s;
      const previous = s.undoStack[s.undoStack.length - 1];
      const current = snapshotFromState(s);
      return {
        ...previous,
        undoStack: s.undoStack.slice(0, -1),
        redoStack: [...s.redoStack, current],
        selectedClipIds: [],
        selectedTransitionId: null,
        pendingSnapshot: null,
        toastMessage: 'Undo',
      };
    }),
  redo: () =>
    set((s) => {
      if (s.redoStack.length === 0) return s;
      const next = s.redoStack[s.redoStack.length - 1];
      const current = snapshotFromState(s);
      return {
        ...next,
        undoStack: [...s.undoStack, current],
        redoStack: s.redoStack.slice(0, -1),
        selectedClipIds: [],
        selectedTransitionId: null,
        pendingSnapshot: null,
        toastMessage: 'Redo',
      };
    }),

  addTrack: (kind) =>
    set((s) => {
      const snap = snapshotFromState(s);
      const sameKind = s.tracks.filter((t) => t.kind === kind);
      const nextOrder = sameKind.length;
      const prefix = kind === 'video' ? 'V' : 'A';
      const newTrack: Track = {
        id: makeId(`track-${kind[0]}`),
        name: `${prefix}${nextOrder + 1}`,
        kind,
        order: nextOrder,
        height: 58,
        locked: false,
        autoSelect: true,
        enabled: true,
        solo: false,
        muted: false,
        volumeDb: 0,
        pan: 0,
      };
      return {
        tracks: [...s.tracks, newTrack],
        undoStack: [...s.undoStack.slice(-79), snap],
        redoStack: [],
        edited: true,
      };
    }),
  deleteTrack: (trackId) =>
    set((s) => {
      const target = s.tracks.find((t) => t.id === trackId);
      if (!target) return s;
      const remainingSame = s.tracks.filter((t) => t.kind === target.kind && t.id !== trackId);
      if (remainingSame.length === 0) {
        return {toastMessage: `At least one ${target.kind} track is required`};
      }
      const snap = snapshotFromState(s);
      const reordered = remainingSame
        .sort((a, b) => a.order - b.order)
        .map((t, idx) => ({...t, order: idx}));
      const otherTracks = s.tracks.filter((t) => t.kind !== target.kind);
      return {
        tracks: [...otherTracks, ...reordered],
        clips: s.clips.filter((c) => c.trackId !== trackId),
        transitions: s.transitions.filter((tr) => tr.trackId !== trackId),
        undoStack: [...s.undoStack.slice(-79), snap],
        redoStack: [],
        edited: true,
      };
    }),
  renameTrack: (trackId, name) =>
    set((s) => ({
      tracks: s.tracks.map((t) =>
        t.id === trackId ? {...t, name: name.trim() || t.name} : t,
      ),
      edited: true,
    })),
  resizeTrack: (trackId, height) =>
    set((s) => ({
      tracks: s.tracks.map((t) =>
        t.id === trackId ? {...t, height: Math.max(36, Math.min(180, Math.round(height)))} : t,
      ),
    })),
  updateTrack: (trackId, patch) =>
    set((s) => ({
      tracks: s.tracks.map((t) => (t.id === trackId ? {...t, ...patch} : t)),
      edited: true,
    })),

  placeMediaOnTimeline: (mediaId, targetTrackId, startFrame, options = {}) =>
    set((s) => {
      const media = s.mediaItems.find((m) => m.id === mediaId);
      if (!media) return s;
      const snap = snapshotFromState(s);
      const sourceIn = Math.max(0, Math.min(media.durationFrames - 1, options.sourceIn ?? 0));
      const sourceOut =
        options.sourceOut !== undefined
          ? Math.max(sourceIn + 1, Math.min(media.durationFrames, options.sourceOut))
          : media.durationFrames;
      const durationFrames = Math.max(1, sourceOut - sourceIn);

      const defaultVideoTrack =
        s.tracks.find((t) => t.kind === 'video' && t.order === 0) ??
        s.tracks.find((t) => t.kind === 'video');
      const defaultAudioTrack =
        s.tracks.find((t) => t.kind === 'audio' && t.order === 0) ??
        s.tracks.find((t) => t.kind === 'audio');

      const requestedTrack = s.tracks.find((t) => t.id === targetTrackId);
      const incoming: Clip[] = [];
      const linkedGroupId =
        media.kind === 'video' && media.hasAudio && defaultAudioTrack ? makeId('lnk') : null;

      if (media.kind === 'audio') {
        const audioTrack =
          requestedTrack?.kind === 'audio' ? requestedTrack : defaultAudioTrack;
        if (!audioTrack || audioTrack.locked) return s;
        incoming.push({
          id: makeId('clip'),
          name: media.name,
          mediaId: media.id,
          trackId: audioTrack.id,
          startFrame: Math.max(0, Math.round(startFrame)),
          durationFrames,
          sourceInFrame: sourceIn,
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
          kind: 'audio',
        });
      } else {
        const videoTrack =
          requestedTrack?.kind === 'video' ? requestedTrack : defaultVideoTrack;
        if (!videoTrack || videoTrack.locked) return s;
        incoming.push({
          id: makeId('clip'),
          name: media.name,
          mediaId: media.id,
          trackId: videoTrack.id,
          startFrame: Math.max(0, Math.round(startFrame)),
          durationFrames,
          sourceInFrame: sourceIn,
          speed: 1,
          linkedGroupId,
          enabled: true,
          transform: {...DEFAULT_TRANSFORM},
          crop: {...DEFAULT_CROP},
          composite: {...DEFAULT_COMPOSITE},
          volume: 0,
          pan: 0,
          fadeIn: 0,
          fadeOut: 0,
          effects: [],
          kind: media.kind,
        });
        if (media.kind === 'video' && media.hasAudio && defaultAudioTrack && !defaultAudioTrack.locked) {
          incoming.push({
            id: makeId('clip'),
            name: media.name,
            mediaId: media.id,
            trackId: defaultAudioTrack.id,
            startFrame: Math.max(0, Math.round(startFrame)),
            durationFrames,
            sourceInFrame: sourceIn,
            speed: 1,
            linkedGroupId,
            enabled: true,
            transform: {...DEFAULT_TRANSFORM},
            crop: {...DEFAULT_CROP},
            composite: {...DEFAULT_COMPOSITE},
            volume: 0,
            pan: 0,
            fadeIn: 0,
            fadeOut: 0,
            effects: [],
            kind: 'audio',
          });
        }
      }

      const nextClips =
        options.mode === 'insert'
          ? insertClips(s.clips, incoming)
          : overwriteClips(s.clips, incoming);

      return {
        clips: nextClips,
        selectedClipIds: incoming.map((c) => c.id),
        selectedTransitionId: null,
        undoStack: [...s.undoStack.slice(-79), snap],
        redoStack: [],
        edited: true,
        toastMessage: `Added "${media.name}"`,
      };
    }),

  insertTitleOrGenerator: (kind, variant, targetTrackId, startFrame) =>
    set((s) => {
      const snap = snapshotFromState(s);
      const videoTrack =
        s.tracks.find((t) => t.id === targetTrackId && t.kind === 'video') ??
        s.tracks.find((t) => t.kind === 'video' && t.order === 1) ??
        s.tracks.find((t) => t.kind === 'video');
      if (!videoTrack || videoTrack.locked) return s;

      const clip: Clip = {
        id: makeId('clip'),
        name:
          kind === 'title'
            ? variant === 'lower-third'
              ? 'Lower Third'
              : 'Text Title'
            : 'Solid Color',
        mediaId: `${kind}-${variant}`,
        trackId: videoTrack.id,
        startFrame: Math.max(0, Math.round(startFrame)),
        durationFrames: s.fps * 4,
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
        kind,
        titleConfig:
          kind === 'title'
            ? {
                text: variant === 'lower-third' ? 'Speaker Name' : 'Your Title Here',
                subtitle: variant === 'lower-third' ? 'Creative Director' : undefined,
                variant: variant === 'lower-third' ? 'lower-third' : 'text',
                fontFamily: 'Inter, system-ui, sans-serif',
                fontSize: variant === 'lower-third' ? 38 : 64,
                color: '#FFFFFF',
                backgroundColor: variant === 'lower-third' ? '#E64B3D' : 'transparent',
                align: variant === 'lower-third' ? 'left' : 'center',
                posX: 0,
                posY: variant === 'lower-third' ? 0.28 : 0,
              }
            : undefined,
        generatorConfig:
          kind === 'generator'
            ? {kind: 'solid-color', color: '#2E4057'}
            : undefined,
      };

      return {
        clips: overwriteClips(s.clips, [clip]),
        selectedClipIds: [clip.id],
        selectedTransitionId: null,
        inspectorTab: 'video',
        undoStack: [...s.undoStack.slice(-79), snap],
        redoStack: [],
        edited: true,
        toastMessage: `Added ${clip.name}`,
      };
    }),

  replaceSelectedClipWithSource: () => {
    const s = get();
    if (!s.sourceMediaId || s.selectedClipIds.length === 0) {
      s.setToast('Select a clip and load media in Source viewer to replace');
      return;
    }
    const media = s.mediaItems.find((m) => m.id === s.sourceMediaId);
    const target = s.clips.find((c) => c.id === s.selectedClipIds[0]);
    if (!media || !target) return;
    const snap = snapshotFromState(s);
    const srcIn = s.sourceInFrame ?? 0;
    set({
      clips: s.clips.map((c) =>
        c.id === target.id
          ? {
              ...c,
              mediaId: media.id,
              name: media.name,
              sourceInFrame: Math.min(srcIn, Math.max(0, media.durationFrames - 1)),
              kind: media.kind,
            }
          : c,
      ),
      undoStack: [...s.undoStack.slice(-79), snap],
      redoStack: [],
      edited: true,
      toastMessage: `Replaced with "${media.name}"`,
    });
  },

  moveSelectedClipsLive: (initialClips, deltaFrames, trackOffset) =>
    set((s) => {
      if (s.positionLock) return s;
      const movingIds = new Set(s.selectedClipIds);
      const lockedTrackIds = new Set(s.tracks.filter((t) => t.locked).map((t) => t.id));
      const initialMoving = initialClips.filter(
        (c) => movingIds.has(c.id) && !lockedTrackIds.has(c.trackId),
      );
      if (initialMoving.length === 0) return s;

      // Prevent moving before frame 0
      const minStart = Math.min(...initialMoving.map((c) => c.startFrame));
      const clampedDelta = Math.max(deltaFrames, -minStart);

      const moved: Clip[] = initialMoving.map((c) => {
        let nextTrackId = c.trackId;
        if (trackOffset && c.id === trackOffset.anchorClipId) {
          const cand = s.tracks.find((t) => t.id === trackOffset.targetTrackId);
          const orig = s.tracks.find((t) => t.id === c.trackId);
          if (cand && orig && !cand.locked && cand.kind === orig.kind) {
            nextTrackId = cand.id;
          }
        }
        return {
          ...c,
          trackId: nextTrackId,
          startFrame: Math.max(0, c.startFrame + clampedDelta),
        };
      });

      const base = initialClips.filter((c) => !movingIds.has(c.id));
      return {
        clips: overwriteClips(base, moved),
      };
    }),

  trimClipLive: (initialClips, clipId, edge, deltaFrames, ripple = false) =>
    set((s) => {
      const mediaById: Record<string, MediaItem> = {};
      for (const m of s.mediaItems) mediaById[m.id] = m;
      return {
        clips: trimClipEdge(initialClips, mediaById, clipId, edge, deltaFrames, {
          ripple,
          linkedSelection: s.linkedSelection,
        }),
      };
    }),

  rollEditLive: (initialClips, leftClipId, rightClipId, deltaFrames) =>
    set((s) => {
      const mediaById: Record<string, MediaItem> = {};
      for (const m of s.mediaItems) mediaById[m.id] = m;
      return {
        clips: rollEditCutPoint(initialClips, mediaById, leftClipId, rightClipId, deltaFrames),
      };
    }),

  splitAtFrame: (frame, targetClipId) =>
    set((s) => {
      const atFrame = typeof frame === 'number' ? frame : getPlayheadFrame();
      const {clips: nextClips, newRightIds} = splitClipsAtFrame(s.clips, s.tracks, atFrame, {
        targetClipId,
        linkedSelection: s.linkedSelection,
      });
      if (newRightIds.length === 0) {
        return {toastMessage: 'Move playhead inside a clip to split'};
      }
      const snap = snapshotFromState(s);
      return {
        clips: nextClips,
        selectedClipIds: newRightIds,
        undoStack: [...s.undoStack.slice(-79), snap],
        redoStack: [],
        edited: true,
        toastMessage: `Split at frame ${atFrame}`,
      };
    }),

  deleteSelected: (ripple) =>
    set((s) => {
      if (s.selectedTransitionId) {
        const snap = snapshotFromState(s);
        return {
          transitions: s.transitions.filter((t) => t.id !== s.selectedTransitionId),
          selectedTransitionId: null,
          undoStack: [...s.undoStack.slice(-79), snap],
          redoStack: [],
          edited: true,
          toastMessage: 'Transition removed',
        };
      }
      if (s.selectedClipIds.length === 0) return s;
      const locked = new Set(s.tracks.filter((t) => t.locked).map((t) => t.id));
      const ids = expandLinkedClipIds(s.clips, s.selectedClipIds, s.linkedSelection).filter(
        (id) => {
          const c = s.clips.find((x) => x.id === id);
          return c && !locked.has(c.trackId);
        },
      );
      if (ids.length === 0) return s;
      const snap = snapshotFromState(s);
      const res = ripple
        ? rippleDeleteClips(s.clips, s.transitions, ids)
        : deleteClipsLeaveGap(s.clips, s.transitions, ids);
      return {
        clips: res.clips,
        transitions: res.transitions,
        selectedClipIds: [],
        undoStack: [...s.undoStack.slice(-79), snap],
        redoStack: [],
        edited: true,
        toastMessage: ripple ? 'Ripple deleted' : 'Deleted clip',
      };
    }),

  toggleEnableSelected: () =>
    set((s) => {
      if (s.selectedClipIds.length === 0) return s;
      const snap = snapshotFromState(s);
      const setIds = new Set(s.selectedClipIds);
      const first = s.clips.find((c) => setIds.has(c.id));
      const targetVal = first ? !first.enabled : true;
      return {
        clips: s.clips.map((c) => (setIds.has(c.id) ? {...c, enabled: targetVal} : c)),
        undoStack: [...s.undoStack.slice(-79), snap],
        redoStack: [],
        edited: true,
        toastMessage: targetVal ? 'Clip enabled' : 'Clip disabled',
      };
    }),

  toggleLinkSelected: () =>
    set((s) => {
      if (s.selectedClipIds.length === 0) return s;
      const snap = snapshotFromState(s);
      const setIds = new Set(s.selectedClipIds);
      const selected = s.clips.filter((c) => setIds.has(c.id));
      const allLinkedSame =
        selected.length > 1 &&
        selected[0].linkedGroupId !== null &&
        selected.every((c) => c.linkedGroupId === selected[0].linkedGroupId);
      const nextGroup = allLinkedSame || selected.length === 1 ? null : makeId('lnk');
      return {
        clips: s.clips.map((c) => (setIds.has(c.id) ? {...c, linkedGroupId: nextGroup} : c)),
        undoStack: [...s.undoStack.slice(-79), snap],
        redoStack: [],
        edited: true,
        toastMessage: nextGroup ? 'Clips linked' : 'Clips unlinked',
      };
    }),

  setClipSpeed: (clipIds, speed) =>
    set((s) => {
      const safe = Math.max(0.25, Math.min(4, speed));
      const snap = snapshotFromState(s);
      const setIds = new Set(clipIds);
      return {
        clips: s.clips.map((c) => {
          if (!setIds.has(c.id)) return c;
          const newDur = Math.max(4, Math.round((c.durationFrames * c.speed) / safe));
          return {...c, speed: safe, durationFrames: newDur};
        }),
        undoStack: [...s.undoStack.slice(-79), snap],
        redoStack: [],
        edited: true,
        toastMessage: `Speed set to ${safe}x`,
      };
    }),

  setClipColor: (clipIds, hex) =>
    set((s) => {
      const snap = snapshotFromState(s);
      const setIds = new Set(clipIds);
      return {
        clips: s.clips.map((c) => (setIds.has(c.id) ? {...c, color: hex || undefined} : c)),
        undoStack: [...s.undoStack.slice(-79), snap],
        redoStack: [],
        edited: true,
      };
    }),

  updateClip: (clipId, patch, recordUndo = false) =>
    set((s) => {
      const nextClips = s.clips.map((c) => (c.id === clipId ? {...c, ...patch} : c));
      if (recordUndo) {
        return {
          clips: nextClips,
          undoStack: [...s.undoStack.slice(-79), snapshotFromState(s)],
          redoStack: [],
          edited: true,
        };
      }
      return {clips: nextClips, edited: true};
    }),

  updateClipFade: (clipId, edge, frames) =>
    set((s) => ({
      clips: s.clips.map((c) => {
        if (c.id !== clipId) return c;
        const clamped = Math.max(0, Math.min(Math.floor(c.durationFrames / 2), Math.round(frames)));
        return edge === 'in' ? {...c, fadeIn: clamped} : {...c, fadeOut: clamped};
      }),
      edited: true,
    })),

  addEffectToClip: (clipId, type) =>
    set((s) => {
      const snap = snapshotFromState(s);
      const fx = defaultEffectInstance(type);
      return {
        clips: s.clips.map((c) =>
          c.id === clipId ? {...c, effects: [...c.effects, fx]} : c,
        ),
        selectedClipIds: [clipId],
        inspectorTab: 'effects',
        undoStack: [...s.undoStack.slice(-79), snap],
        redoStack: [],
        edited: true,
        toastMessage: `Applied ${fx.name}`,
      };
    }),

  updateEffectOnClip: (clipId, effectId, patch, recordUndo = false) =>
    set((s) => {
      const nextClips = s.clips.map((c) =>
        c.id === clipId
          ? {
              ...c,
              effects: c.effects.map((e) => (e.id === effectId ? {...e, ...patch} : e)),
            }
          : c,
      );
      if (recordUndo) {
        return {
          clips: nextClips,
          undoStack: [...s.undoStack.slice(-79), snapshotFromState(s)],
          redoStack: [],
          edited: true,
        };
      }
      return {clips: nextClips, edited: true};
    }),

  removeEffectFromClip: (clipId, effectId) =>
    set((s) => {
      const snap = snapshotFromState(s);
      return {
        clips: s.clips.map((c) =>
          c.id === clipId ? {...c, effects: c.effects.filter((e) => e.id !== effectId)} : c,
        ),
        undoStack: [...s.undoStack.slice(-79), snap],
        redoStack: [],
        edited: true,
      };
    }),

  addTransition: (trackId, cutFrame, type, durationFrames = 24) =>
    set((s) => {
      const snap = snapshotFromState(s);
      const next = upsertTransitionAtCut(
        s.transitions,
        s.clips,
        trackId,
        cutFrame,
        type,
        durationFrames,
      );
      if (next === s.transitions) return s;
      return {
        transitions: next,
        undoStack: [...s.undoStack.slice(-79), snap],
        redoStack: [],
        edited: true,
        toastMessage: `Added ${type.replace(/-/g, ' ')}`,
      };
    }),

  addDefaultTransitionAtPlayhead: () => {
    const s = get();
    const frame = getPlayheadFrame();
    const vTrack = s.tracks.find((t) => t.kind === 'video' && t.order === 0) ?? s.tracks[0];
    if (!vTrack) return;
    const pts = getEditPoints(s.clips, [vTrack.id]);
    const nearest = pts.reduce((best, p) =>
      Math.abs(p - frame) < Math.abs(best - frame) ? p : best,
    0);
    s.addTransition(vTrack.id, nearest, 'cross-dissolve', 24);
  },

  updateTransition: (id, patch, recordUndo = false) =>
    set((s) => {
      const next = s.transitions.map((t) => (t.id === id ? {...t, ...patch} : t));
      if (recordUndo) {
        return {
          transitions: next,
          undoStack: [...s.undoStack.slice(-79), snapshotFromState(s)],
          redoStack: [],
          edited: true,
        };
      }
      return {transitions: next, edited: true};
    }),

  removeTransition: (id) =>
    set((s) => {
      const snap = snapshotFromState(s);
      return {
        transitions: s.transitions.filter((t) => t.id !== id),
        selectedTransitionId: s.selectedTransitionId === id ? null : s.selectedTransitionId,
        undoStack: [...s.undoStack.slice(-79), snap],
        redoStack: [],
        edited: true,
      };
    }),

  addMarker: (frame, note = '') =>
    set((s) => {
      const at = typeof frame === 'number' ? frame : getPlayheadFrame();
      const marker: Marker = {
        id: makeId('mkr'),
        frame: at,
        name: `Marker ${s.markers.length + 1}`,
        note,
        color: '#E64B3D',
      };
      return {markers: [...s.markers, marker], edited: true, toastMessage: 'Marker added'};
    }),
  deleteMarker: (id) =>
    set((s) => ({markers: s.markers.filter((m) => m.id !== id), edited: true})),
  addFlagToSelected: () =>
    set((s) => {
      if (s.selectedClipIds.length === 0) return {toastMessage: 'Select a clip to add a flag'};
      const newFlags = s.selectedClipIds.map((clipId) => ({
        id: makeId('flg'),
        clipId,
        color: '#E64B3D',
        note: 'Flag',
      }));
      return {flags: [...s.flags, ...newFlags], edited: true, toastMessage: 'Flag added'};
    }),

  copySelected: () =>
    set((s) => {
      const setIds = new Set(s.selectedClipIds);
      const copied = s.clips.filter((c) => setIds.has(c.id));
      if (copied.length === 0) return s;
      return {
        clipboardClips: copied.map((c) => ({...c})),
        toastMessage: `Copied ${copied.length} clip${copied.length > 1 ? 's' : ''}`,
      };
    }),
  cutSelected: () => {
    const s = get();
    if (s.selectedClipIds.length === 0) return;
    s.copySelected();
    s.deleteSelected(false);
  },
  pasteAtPlayhead: () =>
    set((s) => {
      if (s.clipboardClips.length === 0) return s;
      const snap = snapshotFromState(s);
      const minStart = Math.min(...s.clipboardClips.map((c) => c.startFrame));
      const targetStart = getPlayheadFrame();
      const groupRemap = new Map<string, string>();
      const pasted: Clip[] = s.clipboardClips.map((c) => {
        let newGroup: string | null = null;
        if (c.linkedGroupId) {
          if (!groupRemap.has(c.linkedGroupId)) groupRemap.set(c.linkedGroupId, makeId('lnk'));
          newGroup = groupRemap.get(c.linkedGroupId)!;
        }
        return {
          ...c,
          id: makeId('clip'),
          startFrame: Math.max(0, targetStart + (c.startFrame - minStart)),
          linkedGroupId: newGroup,
        };
      });
      return {
        clips: overwriteClips(s.clips, pasted),
        selectedClipIds: pasted.map((c) => c.id),
        undoStack: [...s.undoStack.slice(-79), snap],
        redoStack: [],
        edited: true,
        toastMessage: `Pasted ${pasted.length} clip${pasted.length > 1 ? 's' : ''}`,
      };
    }),

  jumpToEditPoint: (direction) => {
    const s = get();
    const current = getPlayheadFrame();
    const pts = getEditPoints(s.clips);
    if (direction > 0) {
      const next = pts.find((p) => p > current);
      if (typeof next === 'number') setPlayheadFrameImmediate(next);
    } else {
      const prev = [...pts].reverse().find((p) => p < current);
      if (typeof prev === 'number') setPlayheadFrameImmediate(prev);
    }
  },

  loadDemoData: (data) =>
    set((s) => {
      const snap = snapshotFromState(s);
      setPlayheadFrameImmediate(0);
      return {
        mediaItems: [...s.mediaItems, ...data.mediaItems],
        clips: data.clips,
        transitions: data.transitions,
        selectedClipIds: [],
        selectedTransitionId: null,
        sourceMediaId: data.mediaItems[0]?.id ?? null,
        undoStack: [...s.undoStack.slice(-79), snap],
        redoStack: [],
        projectName: 'CutStudio Demo',
        edited: true,
        toastMessage: 'Demo project loaded',
      };
    }),

  resetProject: () =>
    set((s) => {
      const snap = snapshotFromState(s);
      setPlayheadFrameImmediate(0);
      return {
        tracks: createInitialTracks(),
        clips: [],
        transitions: [],
        markers: [],
        flags: [],
        selectedClipIds: [],
        selectedTransitionId: null,
        isPlaying: false,
        undoStack: [...s.undoStack.slice(-79), snap],
        redoStack: [],
        projectName: 'Untitled Project',
        edited: false,
        toastMessage: 'New timeline created',
      };
    }),
}));

export function getMaxTimelineFrame(): number {
  const s = useCutStudioStore.getState();
  return Math.max(getTimelineDurationFrames(s.clips), ...s.markers.map((m) => m.frame), 0);
}

export {getClipEnd};
