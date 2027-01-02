import {useEffect, useRef, useState} from 'react';
import {buildDemoProject} from '../mediaUtils';
import {
  getMaxTimelineFrame,
  getPlayheadFrame,
  setPlayheadFrameImmediate,
  useCutStudioStore,
} from '../store';

interface MenuItem {
  label?: string;
  shortcut?: string;
  action?: () => void;
  disabled?: boolean;
  divider?: boolean;
  tooltip?: string;
}

interface MenuBarProps {
  onTriggerImport: () => void;
  onZoomToFit: () => void;
}

export function MenuBar({onTriggerImport, onZoomToFit}: MenuBarProps) {
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const store = useCutStudioStore();

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    window.addEventListener('mousedown', onDocClick);
    return () => window.removeEventListener('mousedown', onDocClick);
  }, []);

  const menus: Record<string, MenuItem[]> = {
    File: [
      {label: 'New Timeline', shortcut: '', action: () => store.resetProject()},
      {
        label: 'Load Demo Project',
        action: () => store.loadDemoData(buildDemoProject(store.tracks)),
      },
      {divider: true},
      {label: 'Import Media...', shortcut: '', action: onTriggerImport},
      {label: 'Project Settings...', disabled: true, tooltip: 'Coming soon'},
      {label: 'Export Timeline...', disabled: true, tooltip: 'Use the studio Export tab'},
    ],
    Edit: [
      {label: 'Undo', shortcut: 'Ctrl+Z', action: () => store.undo(), disabled: store.undoStack.length === 0},
      {label: 'Redo', shortcut: 'Ctrl+Shift+Z', action: () => store.redo(), disabled: store.redoStack.length === 0},
      {divider: true},
      {label: 'Cut', shortcut: 'Ctrl+X', action: () => store.cutSelected(), disabled: store.selectedClipIds.length === 0},
      {label: 'Copy', shortcut: 'Ctrl+C', action: () => store.copySelected(), disabled: store.selectedClipIds.length === 0},
      {label: 'Paste', shortcut: 'Ctrl+V', action: () => store.pasteAtPlayhead(), disabled: store.clipboardClips.length === 0},
      {divider: true},
      {label: 'Select All', shortcut: 'Ctrl+A', action: () => store.selectAllClips()},
      {label: 'Delete (Leave Gap)', shortcut: 'Backspace', action: () => store.deleteSelected(false)},
      {label: 'Ripple Delete', shortcut: 'Delete', action: () => store.deleteSelected(true)},
    ],
    Trim: [
      {label: 'Selection Mode', shortcut: 'A', action: () => store.setToolMode('select')},
      {label: 'Trim Edit Mode', shortcut: 'T', action: () => store.setToolMode('trim')},
      {label: 'Blade Edit Mode', shortcut: 'B', action: () => store.setToolMode('blade')},
      {divider: true},
      {label: 'Dynamic Trim Mode', disabled: true, tooltip: 'Coming soon'},
    ],
    Timeline: [
      {label: 'Split at Playhead', shortcut: 'Ctrl+B', action: () => store.splitAtFrame()},
      {label: 'Add Video Transition', shortcut: 'Ctrl+T', action: () => store.addDefaultTransitionAtPlayhead()},
      {divider: true},
      {label: 'Add Video Track', action: () => store.addTrack('video')},
      {label: 'Add Audio Track', action: () => store.addTrack('audio')},
      {divider: true},
      {label: `${store.snapping ? '✓ ' : ''}Snapping`, shortcut: 'N', action: () => store.toggleSnapping()},
      {label: `${store.linkedSelection ? '✓ ' : ''}Linked Selection`, action: () => store.toggleLinkedSelection()},
      {label: `${store.positionLock ? '✓ ' : ''}Position Lock`, action: () => store.togglePositionLock()},
    ],
    Clip: [
      {label: 'Enable / Disable Clip', shortcut: 'D', action: () => store.toggleEnableSelected()},
      {label: 'Link / Unlink Clips', action: () => store.toggleLinkSelected()},
      {divider: true},
      {label: 'Speed 0.5x (Slow Mo)', action: () => store.setClipSpeed(store.selectedClipIds, 0.5), disabled: store.selectedClipIds.length === 0},
      {label: 'Speed 1.0x (Normal)', action: () => store.setClipSpeed(store.selectedClipIds, 1), disabled: store.selectedClipIds.length === 0},
      {label: 'Speed 2.0x (Fast)', action: () => store.setClipSpeed(store.selectedClipIds, 2), disabled: store.selectedClipIds.length === 0},
      {divider: true},
      {label: 'Retime Curve...', disabled: true, tooltip: 'Coming soon'},
    ],
    Mark: [
      {
        label: 'Mark In (Source)',
        shortcut: 'I',
        action: () => store.setSourceIn(store.sourcePlayheadFrame),
      },
      {
        label: 'Mark Out (Source)',
        shortcut: 'O',
        action: () => store.setSourceOut(store.sourcePlayheadFrame),
      },
      {label: 'Clear In / Out', action: () => { store.setSourceIn(null); store.setSourceOut(null); }},
      {divider: true},
      {label: 'Add Marker', shortcut: 'M', action: () => store.addMarker()},
      {label: 'Add Flag to Selected', action: () => store.addFlagToSelected()},
    ],
    View: [
      {label: `${store.singleViewerMode ? '✓ ' : ''}Single Viewer Mode`, action: () => store.toggleSingleViewerMode()},
      {label: 'Zoom to Fit Timeline', shortcut: 'Shift+Z', action: onZoomToFit},
      {divider: true},
      {label: `${store.panels.mediaPool ? '✓ ' : ''}Media Pool`, action: () => store.togglePanel('mediaPool')},
      {label: `${store.panels.effects ? '✓ ' : ''}Effects`, action: () => store.togglePanel('effects')},
      {label: `${store.panels.inspector ? '✓ ' : ''}Inspector`, action: () => store.togglePanel('inspector')},
      {label: `${store.panels.mixer ? '✓ ' : ''}Mixer`, action: () => store.togglePanel('mixer')},
    ],
    Playback: [
      {label: store.isPlaying ? 'Pause' : 'Play', shortcut: 'Space', action: () => store.setIsPlaying(!store.isPlaying, 1)},
      {label: 'Stop', shortcut: 'K', action: () => store.setIsPlaying(false, 0)},
      {label: 'Loop Playback', action: () => store.toggleLoop()},
      {divider: true},
      {label: 'Go to Start', shortcut: 'Home', action: () => setPlayheadFrameImmediate(0)},
      {label: 'Go to End', shortcut: 'End', action: () => setPlayheadFrameImmediate(getMaxTimelineFrame())},
      {label: 'Previous Edit', shortcut: 'Up', action: () => store.jumpToEditPoint(-1)},
      {label: 'Next Edit', shortcut: 'Down', action: () => store.jumpToEditPoint(1)},
      {label: 'Step Forward 1 Frame', shortcut: 'Right', action: () => setPlayheadFrameImmediate(getPlayheadFrame() + 1)},
      {label: 'Step Back 1 Frame', shortcut: 'Left', action: () => setPlayheadFrameImmediate(getPlayheadFrame() - 1)},
    ],
    Help: [
      {label: 'CutStudio Edit Page (24 fps)', disabled: true},
      {label: 'Keyboard: Space, J/K/L, A/T/B, Ctrl+B, I/O', disabled: true},
      {label: 'Load Demo Project', action: () => store.loadDemoData(buildDemoProject(store.tracks))},
    ],
  };

  return (
    <div
      ref={barRef}
      className="relative z-50 flex h-[28px] shrink-0 items-center border-b border-[#0E0E10] bg-[#212126] px-2 text-[11.5px] text-[#C8C8CC] select-none"
    >
      <span className="mr-3 text-[11px] font-semibold tracking-wide text-white">
        CutStudio
      </span>
      <div className="flex items-center">
        {Object.keys(menus).map((name) => {
          const isOpen = openMenu === name;
          return (
            <div key={name} className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu(isOpen ? null : name)}
                onMouseEnter={() => {
                  if (openMenu) setOpenMenu(name);
                }}
                className={`h-[22px] rounded-[2px] px-2 text-[11.5px] transition-colors ${
                  isOpen
                    ? 'bg-[#383842] text-white'
                    : 'text-[#C8C8CC] hover:bg-[#2E2E36] hover:text-white'
                }`}
              >
                {name}
              </button>
              {isOpen && (
                <div className="absolute left-0 top-[24px] z-[100] min-w-[216px] rounded-[3px] border border-[#0E0E10] bg-[#28282E] py-1 shadow-2xl">
                  {menus[name].map((item, idx) =>
                    item.divider ? (
                      <div key={idx} className="my-1 h-px bg-[#0E0E10]" />
                    ) : (
                      <button
                        key={idx}
                        type="button"
                        disabled={item.disabled}
                        title={item.tooltip}
                        onClick={() => {
                          if (!item.disabled && item.action) {
                            item.action();
                            setOpenMenu(null);
                          }
                        }}
                        className="flex w-full items-center justify-between px-3 py-1 text-left text-[11.5px] text-[#C8C8CC] hover:bg-[#E64B3D] hover:text-white disabled:cursor-default disabled:text-[#66666E] disabled:hover:bg-transparent"
                      >
                        <span>{item.label}</span>
                        {item.shortcut && (
                          <span className="ml-4 text-[10px] opacity-70">{item.shortcut}</span>
                        )}
                      </button>
                    ),
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div className="ml-auto flex items-center gap-2 text-[10.5px] text-[#85858C] tabular-nums">
        <span>24 fps</span>
        <span>·</span>
        <span>1280×720</span>
      </div>
    </div>
  );
}
