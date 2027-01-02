import {
  AudioLines,
  FolderOpen,
  Info,
  ListTree,
  SlidersHorizontal,
  Sparkles,
  Volume2,
} from 'lucide-react';
import {useState} from 'react';
import {useCutStudioStore} from '../store';

export function PanelToggleBar() {
  const {panels, togglePanel, projectName, setProjectName, edited} = useCutStudioStore();
  const [editingName, setEditingName] = useState(false);

  const btnClass = (active: boolean) =>
    `flex h-[26px] items-center gap-1.5 rounded-[2px] px-2 text-[11px] transition-colors ${
      active
        ? 'bg-[#3A3A44] text-white'
        : 'text-[#C8C8CC] hover:bg-[#2C2C34] hover:text-white'
    }`;

  return (
    <div className="flex h-[36px] shrink-0 items-center justify-between border-b border-[#0E0E10] bg-[#212126] px-2 select-none">
      {/* Left panel toggles */}
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => togglePanel('mediaPool')}
          className={btnClass(panels.mediaPool)}
        >
          <FolderOpen className="h-3.5 w-3.5" strokeWidth={1.7} />
          <span>Media Pool</span>
        </button>
        <button
          type="button"
          onClick={() => togglePanel('effects')}
          className={btnClass(panels.effects)}
        >
          <Sparkles className="h-3.5 w-3.5" strokeWidth={1.7} />
          <span>Effects</span>
        </button>
        <button
          type="button"
          onClick={() => togglePanel('index')}
          className={btnClass(panels.index)}
        >
          <ListTree className="h-3.5 w-3.5" strokeWidth={1.7} />
          <span>Index</span>
        </button>
        <button
          type="button"
          onClick={() => togglePanel('soundLibrary')}
          className={btnClass(panels.soundLibrary)}
        >
          <AudioLines className="h-3.5 w-3.5" strokeWidth={1.7} />
          <span>Sound Library</span>
        </button>
      </div>

      {/* Center editable project name */}
      <div className="flex items-center gap-1.5">
        {editingName ? (
          <input
            type="text"
            autoFocus
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
            onBlur={() => setEditingName(false)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === 'Escape') setEditingName(false);
            }}
            className="h-[22px] w-[180px] rounded-[2px] border border-[#E64B3D] bg-[#1B1B1F] px-2 text-center text-[11.5px] font-medium text-white outline-none"
          />
        ) : (
          <button
            type="button"
            onClick={() => setEditingName(true)}
            title="Click to rename project"
            className="rounded-[2px] px-2 py-0.5 text-[11.5px] font-medium text-white hover:bg-[#2E2E36]"
          >
            {projectName}
          </button>
        )}
        {edited && <span className="text-[10.5px] text-[#85858C]">Edited</span>}
      </div>

      {/* Right panel toggles */}
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => togglePanel('mixer')}
          className={btnClass(panels.mixer)}
        >
          <Volume2 className="h-3.5 w-3.5" strokeWidth={1.7} />
          <span>Mixer</span>
        </button>
        <button
          type="button"
          onClick={() => togglePanel('metadata')}
          className={btnClass(panels.metadata)}
        >
          <Info className="h-3.5 w-3.5" strokeWidth={1.7} />
          <span>Metadata</span>
        </button>
        <button
          type="button"
          onClick={() => togglePanel('inspector')}
          className={btnClass(panels.inspector)}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" strokeWidth={1.7} />
          <span>Inspector</span>
        </button>
      </div>
    </div>
  );
}
