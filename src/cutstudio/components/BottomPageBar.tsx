import {
  Clapperboard,
  Film,
  FolderKanban,
  Layers,
  Palette,
  Rocket,
  Sliders,
} from 'lucide-react';

const PAGES = [
  {id: 'media', label: 'Media', icon: FolderKanban, active: false},
  {id: 'cut', label: 'Cut', icon: Clapperboard, active: false},
  {id: 'edit', label: 'Edit', icon: Film, active: true},
  {id: 'fusion', label: 'Fusion', icon: Layers, active: false},
  {id: 'color', label: 'Color', icon: Palette, active: false},
  {id: 'fairlight', label: 'Fairlight', icon: Sliders, active: false},
  {id: 'deliver', label: 'Deliver', icon: Rocket, active: false},
];

export function BottomPageBar() {
  return (
    <div className="flex h-[40px] shrink-0 items-center justify-center gap-1 border-t border-[#0E0E10] bg-[#212126] select-none">
      {PAGES.map((p) => {
        const Icon = p.icon;
        return (
          <button
            key={p.id}
            type="button"
            disabled={!p.active}
            title={p.active ? 'Edit Page (Active)' : 'Coming soon'}
            className={`flex h-[34px] min-w-[68px] flex-col items-center justify-center gap-0.5 rounded-[2px] px-3 transition-colors ${
              p.active
                ? 'border-b-2 border-[#E64B3D] bg-[#2C2C34] text-white'
                : 'cursor-not-allowed text-[#71717A] opacity-70'
            }`}
          >
            <Icon className="h-3.5 w-3.5" strokeWidth={1.7} />
            <span className="text-[10px] font-medium leading-none">{p.label}</span>
          </button>
        );
      })}
    </div>
  );
}
