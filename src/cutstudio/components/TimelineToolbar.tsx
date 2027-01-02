import {
  ArrowDownToLine,
  ArrowRightToLine,
  Bookmark,
  Flag,
  Link2,
  Lock,
  Magnet,
  Maximize,
  MousePointer2,
  Redo2,
  Replace,
  Scissors,
  SlidersHorizontal,
  Undo2,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {getPlayheadFrame, useCutStudioStore} from '../store';
import {formatDb} from '../timecode';

interface TimelineToolbarProps {
  onZoomToFit: () => void;
}

export function TimelineToolbar({onZoomToFit}: TimelineToolbarProps) {
  const {
    toolMode,
    setToolMode,
    snapping,
    toggleSnapping,
    linkedSelection,
    toggleLinkedSelection,
    positionLock,
    togglePositionLock,
    addFlagToSelected,
    addMarker,
    pixelsPerFrame,
    setPixelsPerFrame,
    masterVolumeDb,
    setMasterVolumeDb,
    masterMuted,
    toggleMasterMute,
    sourceMediaId,
    sourceInFrame,
    sourceOutFrame,
    mediaItems,
    placeMediaOnTimeline,
    replaceSelectedClipWithSource,
    undo,
    redo,
    undoStack,
    redoStack,
  } = useCutStudioStore();

  const btn = (active: boolean) =>
    `flex h-[24px] items-center justify-center gap-1 rounded-[2px] px-1.5 text-[11px] transition-colors ${
      active
        ? 'bg-[#E64B3D] text-white'
        : 'text-[#C8C8CC] hover:bg-[#32323B] hover:text-white'
    }`;

  const handleEditOp = (mode: 'insert' | 'overwrite') => {
    const src = mediaItems.find((m) => m.id === sourceMediaId);
    if (!src) return;
    placeMediaOnTimeline(src.id, null, getPlayheadFrame(), {
      mode,
      sourceIn: sourceInFrame ?? 0,
      sourceOut: sourceOutFrame ?? src.durationFrames,
    });
  };

  return (
    <div className="flex h-[36px] shrink-0 items-center justify-between border-y border-[#0E0E10] bg-[#212126] px-2 select-none">
      {/* Left Edit Tools */}
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => setToolMode('select')}
          title="Selection Mode (A)"
          className={btn(toolMode === 'select')}
        >
          <MousePointer2 className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setToolMode('trim')}
          title="Trim / Ripple / Roll Mode (T)"
          className={btn(toolMode === 'trim')}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setToolMode('blade')}
          title="Blade Edit Mode (B)"
          className={btn(toolMode === 'blade')}
        >
          <Scissors className="h-3.5 w-3.5" />
        </button>

        <div className="mx-1 h-4 w-px bg-[#0E0E10]" />

        <button
          type="button"
          disabled={!sourceMediaId}
          onClick={() => handleEditOp('insert')}
          title="Insert Clip (F9)"
          className="flex h-[24px] items-center gap-1 rounded-[2px] px-1.5 text-[10.5px] text-[#C8C8CC] hover:bg-[#32323B] hover:text-white disabled:opacity-40"
        >
          <ArrowRightToLine className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          disabled={!sourceMediaId}
          onClick={() => handleEditOp('overwrite')}
          title="Overwrite Clip (F10)"
          className="flex h-[24px] items-center gap-1 rounded-[2px] px-1.5 text-[10.5px] text-[#C8C8CC] hover:bg-[#32323B] hover:text-white disabled:opacity-40"
        >
          <ArrowDownToLine className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          disabled={!sourceMediaId}
          onClick={replaceSelectedClipWithSource}
          title="Replace Clip (F11)"
          className="flex h-[24px] items-center gap-1 rounded-[2px] px-1.5 text-[10.5px] text-[#C8C8CC] hover:bg-[#32323B] hover:text-white disabled:opacity-40"
        >
          <Replace className="h-3.5 w-3.5" />
        </button>

        <div className="mx-1 h-4 w-px bg-[#0E0E10]" />

        <button
          type="button"
          onClick={toggleSnapping}
          title="Snapping (N)"
          className={btn(snapping)}
        >
          <Magnet className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={toggleLinkedSelection}
          title="Linked Selection"
          className={btn(linkedSelection)}
        >
          <Link2 className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={togglePositionLock}
          title="Position Lock"
          className={btn(positionLock)}
        >
          <Lock className="h-3.5 w-3.5" />
        </button>

        <div className="mx-1 h-4 w-px bg-[#0E0E10]" />

        <button
          type="button"
          onClick={addFlagToSelected}
          title="Add Flag to Selected Clip"
          className="flex h-[24px] items-center rounded-[2px] px-1.5 text-[#C8C8CC] hover:bg-[#32323B] hover:text-white"
        >
          <Flag className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => addMarker()}
          title="Add Marker (M)"
          className="flex h-[24px] items-center rounded-[2px] px-1.5 text-[#C8C8CC] hover:bg-[#32323B] hover:text-white"
        >
          <Bookmark className="h-3.5 w-3.5" />
        </button>

        <div className="mx-1 h-4 w-px bg-[#0E0E10]" />

        <button
          type="button"
          disabled={undoStack.length === 0}
          onClick={undo}
          title="Undo (Ctrl+Z)"
          className="flex h-[24px] items-center rounded-[2px] px-1 text-[#C8C8CC] hover:bg-[#32323B] hover:text-white disabled:opacity-35"
        >
          <Undo2 className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          disabled={redoStack.length === 0}
          onClick={redo}
          title="Redo (Ctrl+Shift+Z)"
          className="flex h-[24px] items-center rounded-[2px] px-1 text-[#C8C8CC] hover:bg-[#32323B] hover:text-white disabled:opacity-35"
        >
          <Redo2 className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Right Zoom & Master Volume */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onZoomToFit}
          title="Zoom to Fit (Shift+Z)"
          className="flex h-[22px] items-center gap-1 rounded-[2px] px-1.5 text-[10.5px] text-[#C8C8CC] hover:bg-[#32323B] hover:text-white"
        >
          <Maximize className="h-3 w-3" />
        </button>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setPixelsPerFrame(pixelsPerFrame * 0.78)}
            className="p-0.5 text-[#85858C] hover:text-white"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <input
            type="range"
            min={0.2}
            max={16}
            step={0.1}
            value={pixelsPerFrame}
            onChange={(e) => setPixelsPerFrame(Number(e.target.value))}
            className="h-1 w-[84px] cursor-pointer accent-[#E64B3D]"
          />
          <button
            type="button"
            onClick={() => setPixelsPerFrame(pixelsPerFrame * 1.28)}
            className="p-0.5 text-[#85858C] hover:text-white"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="mx-1 h-4 w-px bg-[#0E0E10]" />

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={toggleMasterMute}
            title={masterMuted ? 'Unmute Master' : 'Mute Master'}
            className={`rounded-[2px] p-1 ${
              masterMuted ? 'bg-[#E64B3D] text-white' : 'text-[#C8C8CC] hover:bg-[#32323B]'
            }`}
          >
            {masterMuted ? (
              <VolumeX className="h-3.5 w-3.5" />
            ) : (
              <Volume2 className="h-3.5 w-3.5" />
            )}
          </button>
          <input
            type="range"
            min={-48}
            max={12}
            step={0.5}
            value={masterVolumeDb}
            onChange={(e) => setMasterVolumeDb(Number(e.target.value))}
            title={`Master Volume: ${formatDb(masterVolumeDb)}`}
            className="h-1 w-[64px] cursor-pointer accent-[#E64B3D]"
          />
        </div>
      </div>
    </div>
  );
}
