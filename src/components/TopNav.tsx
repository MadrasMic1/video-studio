import {User} from 'lucide-react';
import {StudioTab} from '../types/studio';

interface TopNavProps {
  activeTab: StudioTab;
  onTabChange: (tab: StudioTab) => void;
}

export function TopNav({activeTab, onTabChange}: TopNavProps) {
  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-[#27272A] bg-[#121214] px-4 sm:px-6">
      {/* Left: Minimal monochrome logo + title */}
      <button
        type="button"
        onClick={() => onTabChange(StudioTab.Pro)}
        className="flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-md focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/60"
        aria-label="AI Video Studio home"
      >
        <span className="flex h-7 w-7 items-center justify-center rounded-md border border-[#27272A] bg-[#1A1A1D]">
          <svg
            width="15"
            height="15"
            viewBox="0 0 16 16"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
          >
            <rect x="1.5" y="2.5" width="13" height="11" rx="1.5" stroke="#F4F4F5" strokeWidth="1.4" />
            <path d="M6.5 5.75L10.75 8L6.5 10.25V5.75Z" fill="#F4F4F5" />
          </svg>
        </span>
        <span className="text-[15px] font-bold tracking-[-0.02em] text-[#F4F4F5]">
          AI Video Studio
        </span>
      </button>

      {/* Center: Prominent Basic | Pro segmented pill toggle */}
      <nav
        aria-label="Workspace mode"
        className="flex shrink-0 items-center rounded-full border border-[#27272A] bg-[#09090B] p-1"
      >
        <button
          type="button"
          onClick={() => onTabChange(StudioTab.Basic)}
          aria-pressed={activeTab === StudioTab.Basic}
          className={`whitespace-nowrap rounded-full px-5 py-1 text-[13px] font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white ${
            activeTab === StudioTab.Basic
              ? 'bg-white text-[#09090B]'
              : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
          }`}
        >
          Basic
        </button>
        <button
          type="button"
          onClick={() => onTabChange(StudioTab.Pro)}
          aria-pressed={activeTab === StudioTab.Pro}
          className={`whitespace-nowrap rounded-full px-5 py-1 text-[13px] font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white ${
            activeTab === StudioTab.Pro
              ? 'bg-white text-[#09090B]'
              : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
          }`}
        >
          Pro
        </button>
      </nav>

      {/* Right: Acid lime GPU Ready dot + monochrome user avatar */}
      <div className="flex shrink-0 items-center gap-4">
        <div className="hidden items-center gap-2 whitespace-nowrap sm:flex">
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#DDF900]" aria-hidden="true" />
          <span className="text-[12px] font-medium tracking-[0.01em] text-[#A1A1AA]">
            GPU Ready
          </span>
        </div>
        <div
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#27272A] bg-[#1A1A1D] text-[#A1A1AA]"
          title="Studio account"
          aria-label="User avatar"
        >
          <User className="h-4 w-4" strokeWidth={1.75} />
        </div>
      </div>
    </header>
  );
}
