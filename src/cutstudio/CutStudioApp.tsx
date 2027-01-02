import React, {useCallback, useEffect, useRef} from 'react';
import {EditorClip} from '../types/studio';
import {audioEngine} from './audioEngine';
import {EffectsPanel} from './components/EffectsPanel';
import {InspectorPanel} from './components/InspectorPanel';
import {MediaPoolPanel} from './components/MediaPoolPanel';
import {MenuBar} from './components/MenuBar';
import {MixerPanel} from './components/MixerPanel';
import {PanelToggleBar} from './components/PanelToggleBar';
import {ResizeHandle} from './components/ResizeHandle';
import {IndexPanel, MetadataPanel, SoundLibraryPanel} from './components/SecondaryPanels';
import {TimelinePanel} from './components/TimelinePanel';
import {TimelineToolbar} from './components/TimelineToolbar';
import {ViewersArea} from './components/ViewersArea';
import {inspectImportedFile} from './mediaUtils';
import {
  getMaxTimelineFrame,
  getPlayheadFrame,
  setPlayheadFrameImmediate,
  useCutStudioStore,
} from './store';
import {makeId, secondsToFrames} from './timecode';
import {DEFAULT_FPS, MediaItem} from './types';

interface CutStudioAppProps {
  studioMediaBin?: EditorClip[];
  onNotify?: (title: string, description?: string) => void;
}

const SCOPED_CSS = `
.cutstudio-root {
  font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  font-size: 11px;
  color: #C8C8CC;
  background-color: #1B1B1F;
}
.cutstudio-root .cs-scroll {
  scrollbar-width: thin;
  scrollbar-color: #3E3E48 #1B1B1F;
}
.cutstudio-root .cs-scroll::-webkit-scrollbar {
  width: 6px;
  height: 6px;
}
.cutstudio-root .cs-scroll::-webkit-scrollbar-track {
  background: #1B1B1F;
}
.cutstudio-root .cs-scroll::-webkit-scrollbar-thumb {
  background-color: #3E3E48;
  border-radius: 2px;
}
.cutstudio-root .cs-scroll::-webkit-scrollbar-thumb:hover {
  background-color: #555562;
}
`;

export function CutStudioApp({studioMediaBin = []}: CutStudioAppProps) {
  const {
    panels,
    panelSizes,
    setPanelSizes,
    isPlaying,
    playbackRate,
    loopPlayback,
    tracks,
    clips,
    transitions,
    mediaItems,
    masterVolumeDb,
    masterMuted,
    fps,
    toastMessage,
    setToast,
    setIsPlaying,
    addMediaItems,
    setPixelsPerFrame,
  } = useCutStudioStore();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const workspaceRef = useRef<HTMLDivElement>(null);
  const timelineScrollRef = useRef<HTMLDivElement>(null);

  // Auto-dismiss CutStudio toast
  useEffect(() => {
    if (!toastMessage) return;
    const t = window.setTimeout(() => setToast(null), 2200);
    return () => window.clearTimeout(t);
  }, [toastMessage, setToast]);

  // Keep AudioEngine mixer parameters synced live
  useEffect(() => {
    audioEngine.updateTrackMixer(tracks, masterVolumeDb, masterMuted);
  }, [tracks, masterVolumeDb, masterMuted]);

  // Master playback loop synced to AudioContext.currentTime
  useEffect(() => {
    if (!isPlaying) {
      audioEngine.stopPlayback(getPlayheadFrame());
      return;
    }

    const mediaById: Record<string, MediaItem> = {};
    for (const m of mediaItems) mediaById[m.id] = m;

    const startFrame = getPlayheadFrame();
    audioEngine.startPlayback(
      startFrame,
      playbackRate || 1,
      clips,
      tracks,
      mediaById,
      transitions,
      masterVolumeDb,
      masterMuted,
      fps,
    );

    let raf = 0;
    const tick = () => {
      const st = useCutStudioStore.getState();
      if (!st.isPlaying) return;
      const maxFrame = Math.max(getMaxTimelineFrame(), 1);
      const nextFrame = audioEngine.getCurrentFrame(st.fps);

      if (st.playbackRate >= 0 && nextFrame >= maxFrame) {
        if (st.loopPlayback) {
          setPlayheadFrameImmediate(0);
          audioEngine.startPlayback(
            0,
            st.playbackRate || 1,
            st.clips,
            st.tracks,
            mediaById,
            st.transitions,
            st.masterVolumeDb,
            st.masterMuted,
            st.fps,
          );
        } else {
          setPlayheadFrameImmediate(maxFrame);
          st.setIsPlaying(false, 0);
          return;
        }
      } else if (st.playbackRate < 0 && nextFrame <= 0) {
        setPlayheadFrameImmediate(0);
        st.setIsPlaying(false, 0);
        return;
      } else {
        setPlayheadFrameImmediate(nextFrame);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      audioEngine.stopPlayback(getPlayheadFrame());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, playbackRate]);

  const handleImportFiles = useCallback(
    async (files: FileList | File[]) => {
      const arr = Array.from(files);
      if (arr.length === 0) return;
      const st = useCutStudioStore.getState();
      const imported = await Promise.all(
        arr.map((f) => inspectImportedFile(f, st.activeBinId)),
      );
      addMediaItems(imported);
      setToast(`Imported ${imported.length} item${imported.length > 1 ? 's' : ''}`);
    },
    [addMediaItems, setToast],
  );

  const handleTriggerImport = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleImportStudioGenerated = useCallback(() => {
    if (studioMediaBin.length === 0) return;
    const existingUrls = new Set(useCutStudioStore.getState().mediaItems.map((m) => m.url));
    const converted: MediaItem[] = studioMediaBin
      .filter((c) => !existingUrls.has(c.src))
      .map((c) => ({
        id: makeId('studio'),
        name: `${c.title}.png`,
        kind: 'image',
        binId: 'bin-master',
        url: c.src,
        durationFrames: secondsToFrames(c.baseDuration || 6, DEFAULT_FPS),
        width: 1280,
        height: 720,
        fps: DEFAULT_FPS,
        mimeType: 'image/png',
        fileSize: 0,
        hasAudio: false,
        thumbnails: [c.src],
        createdAt: Date.now(),
      }));
    if (converted.length > 0) {
      addMediaItems(converted);
      setToast(`Loaded ${converted.length} studio clip${converted.length > 1 ? 's' : ''}`);
    } else {
      setToast('All studio clips already in Media Pool');
    }
  }, [studioMediaBin, addMediaItems, setToast]);

  const handleZoomToFit = useCallback(() => {
    const scroller = timelineScrollRef.current;
    const width = scroller?.clientWidth ?? 900;
    const maxF = Math.max(getMaxTimelineFrame(), fps * 10);
    const target = Math.max(0.2, Math.min(16, (width - 80) / maxF));
    setPixelsPerFrame(target);
    if (scroller) scroller.scrollLeft = 0;
  }, [fps, setPixelsPerFrame]);

  // Global keyboard shortcuts (active whenever Editor tab is mounted)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      const st = useCutStudioStore.getState();
      const ctrl = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (ctrl && key === 'z') {
        e.preventDefault();
        if (e.shiftKey) st.redo();
        else st.undo();
        return;
      }
      if (ctrl && key === 'y') {
        e.preventDefault();
        st.redo();
        return;
      }
      if (ctrl && key === 'b') {
        e.preventDefault();
        st.splitAtFrame();
        return;
      }
      if (ctrl && key === 't') {
        e.preventDefault();
        st.addDefaultTransitionAtPlayhead();
        return;
      }
      if (ctrl && key === 'c') {
        e.preventDefault();
        st.copySelected();
        return;
      }
      if (ctrl && key === 'x') {
        e.preventDefault();
        st.cutSelected();
        return;
      }
      if (ctrl && key === 'v') {
        e.preventDefault();
        st.pasteAtPlayhead();
        return;
      }
      if (ctrl && key === 'a') {
        e.preventDefault();
        st.selectAllClips();
        return;
      }

      if (e.key === ' ') {
        e.preventDefault();
        st.setIsPlaying(!st.isPlaying, 1);
      } else if (key === 'j') {
        const nextRate = st.isPlaying && st.playbackRate < 0 ? Math.max(-4, st.playbackRate * 2) : -1;
        st.setIsPlaying(true, nextRate);
      } else if (key === 'k') {
        st.setIsPlaying(false, 0);
      } else if (key === 'l') {
        const nextRate = st.isPlaying && st.playbackRate > 0 ? Math.min(4, st.playbackRate * 2) : 1;
        st.setIsPlaying(true, nextRate);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setPlayheadFrameImmediate(getPlayheadFrame() - (e.shiftKey ? st.fps : 1));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setPlayheadFrameImmediate(getPlayheadFrame() + (e.shiftKey ? st.fps : 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        st.jumpToEditPoint(-1);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        st.jumpToEditPoint(1);
      } else if (e.key === 'Home') {
        e.preventDefault();
        setPlayheadFrameImmediate(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        setPlayheadFrameImmediate(getMaxTimelineFrame());
      } else if (key === 'i') {
        st.setSourceIn(st.sourcePlayheadFrame);
      } else if (key === 'o') {
        st.setSourceOut(st.sourcePlayheadFrame);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        st.deleteSelected(false);
      } else if (e.key === 'Delete') {
        e.preventDefault();
        st.deleteSelected(true);
      } else if (key === 'd') {
        st.toggleEnableSelected();
      } else if (key === 'a') {
        st.setToolMode('select');
      } else if (key === 't') {
        st.setToolMode('trim');
      } else if (key === 'b') {
        st.setToolMode('blade');
      } else if (key === 'n') {
        st.toggleSnapping();
      } else if (key === 'm') {
        st.addMarker();
      } else if (e.shiftKey && key === 'z') {
        e.preventDefault();
        handleZoomToFit();
      } else if (e.key === 'F9') {
        e.preventDefault();
        const src = st.mediaItems.find((m) => m.id === st.sourceMediaId);
        if (src) st.placeMediaOnTimeline(src.id, null, getPlayheadFrame(), {mode: 'insert'});
      } else if (e.key === 'F10') {
        e.preventDefault();
        const src = st.mediaItems.find((m) => m.id === st.sourceMediaId);
        if (src) st.placeMediaOnTimeline(src.id, null, getPlayheadFrame(), {mode: 'overwrite'});
      } else if (e.key === 'F11') {
        e.preventDefault();
        st.replaceSelectedClipWithSource();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleZoomToFit]);

  const showLeftColumn =
    panels.mediaPool || panels.effects || panels.index || panels.soundLibrary;
  const showRightColumn = panels.inspector || panels.metadata;

  return (
    <div className="cutstudio-root relative flex min-h-0 flex-1 flex-col overflow-hidden">
      <style>{SCOPED_CSS}</style>
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="video/*,audio/*,image/*"
        className="hidden"
        onChange={(e) => {
          if (e.target.files) handleImportFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {/* 1. Menu Bar (28px) */}
      <MenuBar onTriggerImport={handleTriggerImport} onZoomToFit={handleZoomToFit} />

      {/* 2. Panel Toggle Bar (36px) */}
      <PanelToggleBar />

      {/* Main Split Workspace */}
      <div ref={workspaceRef} className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {/* 3. Upper Area (~50% height) */}
        <div
          className="flex min-h-[200px] overflow-hidden"
          style={{flex: `0 0 ${Math.round(panelSizes.upperHeightRatio * 100)}%`}}
        >
          {/* Left Panels (Media Pool / Effects / Index / Sound Library) */}
          {showLeftColumn && (
            <>
              <div
                className="flex min-h-0 shrink-0 flex-col overflow-hidden"
                style={{width: panelSizes.leftWidth}}
              >
                {panels.mediaPool && (
                  <div
                    className="flex min-h-[100px] flex-col overflow-hidden"
                    style={{
                      flex: panels.effects
                        ? `0 0 ${Math.round(panelSizes.mediaPoolRatio * 100)}%`
                        : '1 1 auto',
                    }}
                  >
                    <MediaPoolPanel
                      onImportFiles={handleImportFiles}
                      onTriggerImport={handleTriggerImport}
                      studioGeneratedCount={studioMediaBin.length}
                      onImportStudioGenerated={handleImportStudioGenerated}
                    />
                  </div>
                )}

                {panels.mediaPool && panels.effects && (
                  <ResizeHandle
                    direction="vertical"
                    onDrag={(dy) => {
                      const colH =
                        (workspaceRef.current?.clientHeight ?? 600) * panelSizes.upperHeightRatio;
                      if (colH <= 0) return;
                      setPanelSizes({
                        mediaPoolRatio: Math.max(
                          0.25,
                          Math.min(0.75, panelSizes.mediaPoolRatio + dy / colH),
                        ),
                      });
                    }}
                  />
                )}

                {panels.effects && (
                  <div className="flex min-h-[100px] flex-1 flex-col overflow-hidden">
                    <EffectsPanel />
                  </div>
                )}

                {!panels.mediaPool && !panels.effects && panels.index && <IndexPanel />}
                {!panels.mediaPool && !panels.effects && !panels.index && panels.soundLibrary && (
                  <SoundLibraryPanel />
                )}
              </div>
              <ResizeHandle
                direction="horizontal"
                onDrag={(dx) =>
                  setPanelSizes({
                    leftWidth: Math.max(200, Math.min(480, panelSizes.leftWidth + dx)),
                  })
                }
              />
            </>
          )}

          {/* Extra left docked Index / Sound Library when Media Pool or Effects also open */}
          {(panels.mediaPool || panels.effects) && (panels.index || panels.soundLibrary) && (
            <>
              <div className="flex w-[200px] shrink-0 flex-col overflow-hidden">
                {panels.index && <IndexPanel />}
                {panels.soundLibrary && <SoundLibraryPanel />}
              </div>
              <ResizeHandle direction="horizontal" onDrag={() => {}} />
            </>
          )}

          {/* Center Dual Viewers */}
          <ViewersArea />

          {/* Right Inspector / Metadata */}
          {showRightColumn && (
            <>
              <ResizeHandle
                direction="horizontal"
                onDrag={(dx) =>
                  setPanelSizes({
                    inspectorWidth: Math.max(240, Math.min(520, panelSizes.inspectorWidth - dx)),
                  })
                }
              />
              <div
                className="flex min-h-0 shrink-0 flex-col overflow-hidden"
                style={{width: panelSizes.inspectorWidth}}
              >
                {panels.inspector && (
                  <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
                    <InspectorPanel />
                  </div>
                )}
                {panels.metadata && (
                  <div className={panels.inspector ? 'h-[160px] shrink-0 border-t border-[#0E0E10]' : 'flex-1'}>
                    <MetadataPanel />
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Horizontal divider between upper area and timeline */}
        <ResizeHandle
          direction="vertical"
          onDrag={(dy) => {
            const h = workspaceRef.current?.clientHeight ?? 600;
            if (h <= 0) return;
            setPanelSizes({
              upperHeightRatio: Math.max(0.28, Math.min(0.72, panelSizes.upperHeightRatio + dy / h)),
            });
          }}
        />

        {/* 4. Timeline Toolbar (36px) */}
        <TimelineToolbar onZoomToFit={handleZoomToFit} />

        {/* 5. Timeline + Optional Docked Mixer */}
        <div className="flex min-h-[160px] flex-1 overflow-hidden">
          <TimelinePanel
            onTriggerImport={handleTriggerImport}
            scrollContainerRef={timelineScrollRef}
          />
          {panels.mixer && (
            <>
              <ResizeHandle
                direction="horizontal"
                onDrag={(dx) =>
                  setPanelSizes({
                    mixerWidth: Math.max(150, Math.min(460, panelSizes.mixerWidth - dx)),
                  })
                }
              />
              <div style={{width: panelSizes.mixerWidth}} className="shrink-0 overflow-hidden">
                <MixerPanel />
              </div>
            </>
          )}
        </div>
      </div>

      {/* Subtle Toast Notification */}
      {toastMessage && (
        <div className="pointer-events-none fixed bottom-[52px] left-1/2 z-[400] -translate-x-1/2 rounded-[2px] border border-[#0E0E10] bg-[#28282E] px-3 py-1 text-[11px] font-medium text-white shadow-xl">
          {toastMessage}
        </div>
      )}
    </div>
  );
}
