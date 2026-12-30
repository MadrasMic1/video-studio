import {
  Aperture,
  ArrowUpDown,
  Camera,
  Check,
  Film,
  Focus,
  Move,
  Search,
  Sparkles,
  Video,
  X,
} from 'lucide-react';
import {ReactNode, useEffect, useMemo, useRef, useState} from 'react';
import {CAMERA_MOVEMENTS} from '../../data/cinemaPresets';
import {CameraConfigState} from '../../types/studio';
import {CinemaModalShell} from './CinemaModalShell';

interface CameraModalProps {
  isOpen: boolean;
  allowMovement: boolean;
  value: CameraConfigState;
  onChange: (next: CameraConfigState) => void;
  onAppendMovementTag: (moveLabel: string) => void;
  onClose: () => void;
  onResetAll: () => void;
}

type CameraTab = 'setup' | 'movement';
type SortMode = 'default' | 'az' | 'za';

const SETUP_CAMERAS = [
  'Auto',
  'Modern',
  '35mm Film',
  '8mm Film',
  'DV Camcorder',
  'IMAX 70mm',
];

const SETUP_LENSES = [
  'Auto',
  'Clean Sharp',
  'Anamorphic',
  'Vintage Anamorphic',
  'Fisheye',
];

const SETUP_APERTURES = [
  'Auto',
  'f/1.4 Shallow',
  'f/4 Moderate',
  'f/11 Deep Focus',
];

const MOVEMENT_ANIMATIONS: Record<string, string> = {
  Snorricam: 'cam-snorricam 3.2s ease-in-out infinite',
  'Robot arm': 'cam-robot-arm 4s cubic-bezier(0.45, 0, 0.55, 1) infinite',
  'Tilt up': 'cam-tilt-up 4.4s ease-in-out infinite',
  'Rack focus': 'cam-rack-focus 3.8s ease-in-out infinite',
  'Tilt down': 'cam-tilt-down 4.4s ease-in-out infinite',
  POV: 'cam-pov 3.4s ease-in-out infinite',
  'Pan left': 'cam-pan-left 4.8s ease-in-out infinite',
  'Crane up': 'cam-crane-up 5s ease-in-out infinite',
  'Pan right': 'cam-pan-right 4.8s ease-in-out infinite',
  'Crane down': 'cam-crane-down 5s ease-in-out infinite',
  'Side tracking': 'cam-side-tracking 4.2s linear infinite',
  'Pedestal up': 'cam-pedestal-up 4.4s ease-in-out infinite',
  'Pedestal down': 'cam-pedestal-down 4.4s ease-in-out infinite',
  Handheld: 'cam-handheld 2.8s ease-in-out infinite',
  Tracking: 'cam-tracking 4.2s ease-in-out infinite',
  'Drone orbit': 'cam-drone-orbit 5.2s ease-in-out infinite',
  'Dolly zoom': 'cam-dolly-zoom 4.2s ease-in-out infinite',
  'Aerial pullback': 'cam-aerial-pullback 5.4s ease-in-out infinite',
  'Static shot': 'cam-static-shot 4s ease-in-out infinite',
  'Bullet time': 'cam-bullet-time 4.4s cubic-bezier(0.16, 1, 0.3, 1) infinite',
  'Whip pan': 'cam-whip-pan 2.8s ease-in-out infinite',
  'Slow zoom in': 'cam-slow-zoom-in 5.4s ease-in-out infinite',
  'Arc left': 'cam-arc-left 4.8s ease-in-out infinite',
  'Slow zoom out': 'cam-slow-zoom-out 5.4s ease-in-out infinite',
  'Arc right': 'cam-arc-right 4.8s ease-in-out infinite',
  'Truck right': 'cam-truck-right 4.6s ease-in-out infinite',
  'Dolly in': 'cam-dolly-in 4.6s ease-in-out infinite',
  'Truck left': 'cam-truck-left 4.6s ease-in-out infinite',
  'Dolly out': 'cam-dolly-out 4.6s ease-in-out infinite',
  'Slider right': 'cam-slider-right 4.4s ease-in-out infinite',
  'Crash zoom': 'cam-crash-zoom 2.6s cubic-bezier(0.7, 0, 0.2, 1) infinite',
  'Slider left': 'cam-slider-left 4.4s ease-in-out infinite',
  'Helicopter shot': 'cam-helicopter-shot 5.8s ease-in-out infinite',
};

function getCameraIcon(label: string): ReactNode {
  if (label === 'Auto') return <Sparkles className="h-4 w-4" strokeWidth={1.75} />;
  if (label === '35mm Film' || label === '8mm Film' || label === 'IMAX 70mm') {
    return <Film className="h-4 w-4" strokeWidth={1.75} />;
  }
  if (label === 'DV Camcorder') return <Video className="h-4 w-4" strokeWidth={1.75} />;
  return <Camera className="h-4 w-4" strokeWidth={1.75} />;
}

function getLensIcon(label: string): ReactNode {
  if (label === 'Auto') return <Sparkles className="h-4 w-4" strokeWidth={1.75} />;
  return <Focus className="h-4 w-4" strokeWidth={1.75} />;
}

function getApertureIcon(label: string): ReactNode {
  if (label === 'Auto') return <Sparkles className="h-4 w-4" strokeWidth={1.75} />;
  return <Aperture className="h-4 w-4" strokeWidth={1.75} />;
}

interface DrumColumnProps {
  heading: string;
  options: string[];
  selectedValue: string;
  onSelect: (val: string) => void;
  renderIcon: (label: string) => ReactNode;
}

const ROW_HEIGHT = 60;
const ROW_GAP = 10;
const STEP = ROW_HEIGHT + ROW_GAP;
const WHEEL_HEIGHT = 330;

function DrumWheelColumn({
  heading,
  options,
  selectedValue,
  onSelect,
  renderIcon,
}: DrumColumnProps) {
  const activeIndex = Math.max(0, options.indexOf(selectedValue));
  const translateY = WHEEL_HEIGHT / 2 - ROW_HEIGHT / 2 - activeIndex * STEP;

  return (
    <div className="flex flex-col items-center">
      <h3 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#71717A]">
        {heading}
      </h3>

      <div
        className="relative w-full overflow-hidden"
        style={{height: `${WHEEL_HEIGHT}px`}}
      >
        {/* Top & bottom subtle drum fade masks */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-14 bg-gradient-to-b from-[#141416] to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-14 bg-gradient-to-t from-[#141416] to-transparent" />

        <div
          className="flex flex-col transition-transform duration-300 ease-out"
          style={{
            gap: `${ROW_GAP}px`,
            transform: `translateY(${translateY}px)`,
          }}
        >
          {options.map((option, idx) => {
            const isActive = idx === activeIndex;
            const distance = Math.abs(idx - activeIndex);

            return (
              <button
                key={option}
                type="button"
                onClick={() => onSelect(option)}
                aria-pressed={isActive}
                style={{
                  height: `${ROW_HEIGHT}px`,
                  opacity: isActive ? 1 : distance === 1 ? 0.45 : 0.25,
                }}
                className={`flex w-full items-center gap-3 rounded-full px-4 text-left transition-all duration-200 ${
                  isActive
                    ? 'border-2 border-white bg-[#0B0B0D] text-white'
                    : 'border border-[#27272A] bg-[#18181B] text-[#A1A1AA] hover:border-[#3F3F46] hover:opacity-75'
                }`}
              >
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border ${
                    isActive
                      ? 'border-white/25 bg-[#18181B] text-white'
                      : 'border-[#27272A] bg-[#121214] text-[#71717A]'
                  }`}
                >
                  {renderIcon(option)}
                </span>
                <span
                  className={`truncate text-[13px] ${
                    isActive ? 'font-bold text-white' : 'font-medium text-[#A1A1AA]'
                  }`}
                >
                  {option}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function CameraModal({
  isOpen,
  allowMovement,
  value,
  onChange,
  onAppendMovementTag,
  onClose,
  onResetAll,
}: CameraModalProps) {
  const [activeTab, setActiveTab] = useState<CameraTab>('setup');
  const [sortMode, setSortMode] = useState<SortMode>('default');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [justAddedId, setJustAddedId] = useState<string | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!allowMovement && activeTab === 'movement') {
      setActiveTab('setup');
    }
  }, [allowMovement, activeTab]);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
    };
  }, []);

  const isSetupCustomized =
    value.camera !== 'Auto' || value.lens !== 'Auto' || value.aperture !== 'Auto';
  const isMovementCustomized = value.movements.length > 0;

  const filteredMovements = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = CAMERA_MOVEMENTS.filter(
      (m) =>
        !q ||
        m.label.toLowerCase().includes(q) ||
        m.note.toLowerCase().includes(q),
    );
    if (sortMode === 'az') {
      list = [...list].sort((a, b) => a.label.localeCompare(b.label));
    } else if (sortMode === 'za') {
      list = [...list].sort((a, b) => b.label.localeCompare(a.label));
    }
    return list;
  }, [searchQuery, sortMode]);

  const cycleSortMode = () => {
    setSortMode((prev) =>
      prev === 'default' ? 'az' : prev === 'az' ? 'za' : 'default',
    );
  };

  const handlePutOnPrompt = (moveId: string) => {
    onAppendMovementTag(moveId);
    if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
    setJustAddedId(moveId);
    feedbackTimerRef.current = window.setTimeout(() => {
      setJustAddedId(null);
    }, 1100);
  };

  return (
    <CinemaModalShell
      isOpen={isOpen}
      onClose={onClose}
      onResetAll={onResetAll}
      title="Camera"
      maxWidthClass="max-w-[980px]"
    >
      {/* Scoped keyframes for subtle looping movement previews */}
      <style>{`
        @keyframes cam-snorricam {
          0%, 100% { transform: scale(1.12) translate(0, 0) rotate(0deg); }
          25% { transform: scale(1.13) translate(-1.5%, -1.5%) rotate(-0.8deg); }
          75% { transform: scale(1.12) translate(1.5%, 1%) rotate(0.8deg); }
        }
        @keyframes cam-robot-arm {
          0%, 100% { transform: scale(1.08) translate(0, 0) rotate(0deg); }
          50% { transform: scale(1.22) translate(-3%, -2%) rotate(1.5deg); }
        }
        @keyframes cam-tilt-up {
          0%, 100% { transform: scale(1.18) translateY(5%); }
          50% { transform: scale(1.18) translateY(-5%); }
        }
        @keyframes cam-rack-focus {
          0%, 100% { transform: scale(1.06); filter: blur(0px); }
          45% { transform: scale(1.1); filter: blur(2px); }
          65% { transform: scale(1.12); filter: blur(0px); }
        }
        @keyframes cam-tilt-down {
          0%, 100% { transform: scale(1.18) translateY(-5%); }
          50% { transform: scale(1.18) translateY(5%); }
        }
        @keyframes cam-pov {
          0%, 100% { transform: scale(1.1) translate(0, 1%); }
          50% { transform: scale(1.2) translate(0, -1.5%); }
        }
        @keyframes cam-pan-left {
          0%, 100% { transform: scale(1.18) translateX(5%); }
          50% { transform: scale(1.18) translateX(-5%); }
        }
        @keyframes cam-crane-up {
          0%, 100% { transform: scale(1.24) translateY(4%); }
          50% { transform: scale(1.04) translateY(-4%); }
        }
        @keyframes cam-pan-right {
          0%, 100% { transform: scale(1.18) translateX(-5%); }
          50% { transform: scale(1.18) translateX(5%); }
        }
        @keyframes cam-crane-down {
          0%, 100% { transform: scale(1.04) translateY(-4%); }
          50% { transform: scale(1.24) translateY(4%); }
        }
        @keyframes cam-side-tracking {
          0% { transform: scale(1.2) translateX(-6%); }
          50% { transform: scale(1.2) translateX(6%); }
          100% { transform: scale(1.2) translateX(-6%); }
        }
        @keyframes cam-pedestal-up {
          0%, 100% { transform: scale(1.16) translateY(5.5%); }
          50% { transform: scale(1.16) translateY(-5.5%); }
        }
        @keyframes cam-pedestal-down {
          0%, 100% { transform: scale(1.16) translateY(-5.5%); }
          50% { transform: scale(1.16) translateY(5.5%); }
        }
        @keyframes cam-handheld {
          0%, 100% { transform: scale(1.12) translate(0, 0) rotate(0deg); }
          20% { transform: scale(1.13) translate(-1.4%, 0.8%) rotate(-0.7deg); }
          40% { transform: scale(1.12) translate(1.2%, -1.1%) rotate(0.6deg); }
          60% { transform: scale(1.13) translate(-0.8%, -1.2%) rotate(-0.4deg); }
          80% { transform: scale(1.12) translate(1.1%, 0.9%) rotate(0.5deg); }
        }
        @keyframes cam-tracking {
          0%, 100% { transform: scale(1.12) translate(-3%, 1%); }
          50% { transform: scale(1.22) translate(3%, -1%); }
        }
        @keyframes cam-drone-orbit {
          0%, 100% { transform: scale(1.18) translate(-4%, 2%) rotate(-1.2deg); }
          25% { transform: scale(1.14) translate(0%, -3%) rotate(0deg); }
          50% { transform: scale(1.18) translate(4%, 2%) rotate(1.2deg); }
          75% { transform: scale(1.22) translate(0%, 3%) rotate(0deg); }
        }
        @keyframes cam-dolly-zoom {
          0%, 100% { transform: scale(1.03) translateY(0%); filter: contrast(1); }
          50% { transform: scale(1.28) translateY(-2%); filter: contrast(1.08); }
        }
        @keyframes cam-aerial-pullback {
          0%, 100% { transform: scale(1.3) translateY(2%); }
          50% { transform: scale(1.02) translateY(-3%); }
        }
        @keyframes cam-static-shot {
          0%, 100% { transform: scale(1.01); }
        }
        @keyframes cam-bullet-time {
          0% { transform: scale(1.18) translateX(-5%) rotate(-1.8deg); }
          35%, 65% { transform: scale(1.2) translateX(0%) rotate(0deg); }
          100% { transform: scale(1.18) translateX(5%) rotate(1.8deg); }
        }
        @keyframes cam-whip-pan {
          0%, 28% { transform: scale(1.22) translateX(-6%); filter: blur(0px); }
          42% { transform: scale(1.24) translateX(0%); filter: blur(4px); }
          56%, 84% { transform: scale(1.22) translateX(6%); filter: blur(0px); }
          94% { transform: scale(1.24) translateX(0%); filter: blur(3.5px); }
          100% { transform: scale(1.22) translateX(-6%); filter: blur(0px); }
        }
        @keyframes cam-slow-zoom-in {
          0%, 100% { transform: scale(1.02); }
          50% { transform: scale(1.25); }
        }
        @keyframes cam-arc-left {
          0%, 100% { transform: scale(1.18) translate(4.5%, 1%) rotate(1.2deg); }
          50% { transform: scale(1.16) translate(-4.5%, -1.5%) rotate(-1.4deg); }
        }
        @keyframes cam-slow-zoom-out {
          0%, 100% { transform: scale(1.25); }
          50% { transform: scale(1.02); }
        }
        @keyframes cam-arc-right {
          0%, 100% { transform: scale(1.18) translate(-4.5%, 1%) rotate(-1.2deg); }
          50% { transform: scale(1.16) translate(4.5%, -1.5%) rotate(1.4deg); }
        }
        @keyframes cam-truck-right {
          0%, 100% { transform: scale(1.2) translateX(-5.5%); }
          50% { transform: scale(1.2) translateX(5.5%); }
        }
        @keyframes cam-dolly-in {
          0%, 100% { transform: scale(1.03) translateY(1%); }
          50% { transform: scale(1.24) translateY(-1%); }
        }
        @keyframes cam-truck-left {
          0%, 100% { transform: scale(1.2) translateX(5.5%); }
          50% { transform: scale(1.2) translateX(-5.5%); }
        }
        @keyframes cam-dolly-out {
          0%, 100% { transform: scale(1.24) translateY(-1%); }
          50% { transform: scale(1.03) translateY(1%); }
        }
        @keyframes cam-slider-right {
          0%, 100% { transform: scale(1.14) translateX(-3.2%); }
          50% { transform: scale(1.14) translateX(3.2%); }
        }
        @keyframes cam-crash-zoom {
          0%, 35% { transform: scale(1.04); filter: blur(0px); }
          48% { transform: scale(1.34); filter: blur(1.5px); }
          56%, 86% { transform: scale(1.34); filter: blur(0px); }
          100% { transform: scale(1.04); filter: blur(0px); }
        }
        @keyframes cam-slider-left {
          0%, 100% { transform: scale(1.14) translateX(3.2%); }
          50% { transform: scale(1.14) translateX(-3.2%); }
        }
        @keyframes cam-helicopter-shot {
          0%, 100% { transform: scale(1.22) translate(-4%, -2.5%) rotate(-1.5deg); }
          50% { transform: scale(1.06) translate(4%, 2.5%) rotate(1.5deg); }
        }
        @media (prefers-reduced-motion: reduce) {
          .camera-move-preview { animation: none !important; }
        }
      `}</style>

      <div className="flex flex-col md:h-[min(600px,calc(88vh-68px))] md:flex-row">
        {/* Left Sidebar: Setup & Movement */}
        <aside className="flex shrink-0 gap-1.5 border-b border-[#27272A] p-4 md:w-52 md:flex-col md:border-b-0 md:border-r">
          <button
            type="button"
            onClick={() => setActiveTab('setup')}
            className={`flex items-center justify-between gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-[13px] font-medium transition-colors ${
              activeTab === 'setup'
                ? 'bg-[#222226] text-white'
                : 'text-[#A1A1AA] hover:bg-[#1A1A1D] hover:text-[#F4F4F5]'
            }`}
          >
            <span className="flex items-center gap-2.5">
              <Aperture className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span>Setup</span>
            </span>
            {isSetupCustomized && (
              <span
                className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#DDF900]"
                aria-label="Setup customized"
              />
            )}
          </button>

          {allowMovement && (
            <button
              type="button"
              onClick={() => setActiveTab('movement')}
              className={`flex items-center justify-between gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-[13px] font-medium transition-colors ${
                activeTab === 'movement'
                  ? 'bg-[#222226] text-white'
                  : 'text-[#A1A1AA] hover:bg-[#1A1A1D] hover:text-[#F4F4F5]'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Move className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                <span>Movement</span>
              </span>
              {isMovementCustomized && (
                <span
                  className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#DDF900]"
                  aria-label="Movement customized"
                />
              )}
            </button>
          )}
        </aside>

        {/* Main Content Panel */}
        <div className="studio-scrollbar min-h-0 min-w-0 flex-1 overflow-y-auto px-6 pb-6">
          {activeTab === 'setup' ? (
            /* 1. SETUP TAB — 3-Column Vertical Drum / Slot-Wheel Picker */
            <div className="flex h-full min-h-[420px] flex-col justify-center pt-5">
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-3">
                <DrumWheelColumn
                  heading="CAMERA"
                  options={SETUP_CAMERAS}
                  selectedValue={value.camera}
                  onSelect={(camera) => onChange({...value, camera})}
                  renderIcon={getCameraIcon}
                />

                <DrumWheelColumn
                  heading="LENS"
                  options={SETUP_LENSES}
                  selectedValue={value.lens}
                  onSelect={(lens) => onChange({...value, lens})}
                  renderIcon={getLensIcon}
                />

                <DrumWheelColumn
                  heading="APERTURE"
                  options={SETUP_APERTURES}
                  selectedValue={value.aperture}
                  onSelect={(aperture) => onChange({...value, aperture})}
                  renderIcon={getApertureIcon}
                />
              </div>
            </div>
          ) : (
            /* 2. MOVEMENT TAB — Interactive 4-Column Motion Grid with Hover CTA */
            <div>
              {/* Sticky header row */}
              <div className="sticky top-0 z-20 -mx-6 mb-5 border-b border-[#27272A]/60 bg-[#141416]/95 px-6 pb-3.5 pt-5 backdrop-blur-sm">
                <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h3 className="text-[20px] font-bold tracking-[-0.02em] text-white">
                    Direct a camera move
                  </h3>
                  <p className="mt-1 text-[13px] leading-snug text-[#71717A]">
                    Adds to the prompt box, or type{' '}
                    <span className="font-mono font-bold text-[#DDF900]">#</span> there.
                    <br />
                    Several per shot; order matters.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={cycleSortMode}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-[#27272A] bg-[#1A1A1D] px-3.5 py-1.5 text-[12px] font-medium text-[#A1A1AA] transition-colors hover:border-[#3F3F46] hover:bg-[#222226] hover:text-white"
                  >
                    <ArrowUpDown className="h-3.5 w-3.5" strokeWidth={1.75} />
                    <span>
                      {sortMode === 'default'
                        ? 'Sort by'
                        : sortMode === 'az'
                          ? 'Sort: A–Z'
                          : 'Sort: Z–A'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSearchOpen((prev) => !prev);
                      if (searchOpen) setSearchQuery('');
                    }}
                    aria-label={searchOpen ? 'Close search' : 'Search camera moves'}
                    className={`flex h-8 w-8 items-center justify-center rounded-full border transition-colors ${
                      searchOpen
                        ? 'border-white bg-[#222226] text-white'
                        : 'border-[#27272A] bg-[#1A1A1D] text-[#A1A1AA] hover:border-[#3F3F46] hover:text-white'
                    }`}
                  >
                    {searchOpen ? (
                      <X className="h-3.5 w-3.5" strokeWidth={1.85} />
                    ) : (
                      <Search className="h-3.5 w-3.5" strokeWidth={1.85} />
                    )}
                  </button>
                </div>
              </div>

              {/* Inline search input (toggled by Search icon button) */}
              {searchOpen && (
                <div className="relative mt-3">
                  <Search
                    className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#71717A]"
                    strokeWidth={1.75}
                  />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter camera movements..."
                    autoFocus
                    className="w-full rounded-xl border border-[#27272A] bg-[#1A1A1D] py-2 pl-9 pr-4 text-[13px] text-[#F4F4F5] placeholder-[#71717A] focus:border-white/50 focus:outline-none"
                  />
                </div>
              )}
              </div>

              {/* 4-column grid of square rounded-xl animated visual cards */}
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                {filteredMovements.map((move) => {
                  const isAdded = value.movements.includes(move.id);
                  const isJustAdded = justAddedId === move.id;

                  return (
                    <div key={move.id} className="group flex flex-col items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handlePutOnPrompt(move.id)}
                        className={`relative aspect-square w-full overflow-hidden rounded-xl bg-[#1A1A1D] transition-colors ${
                          isAdded
                            ? 'border-[1.5px] border-white'
                            : 'border border-[#27272A] hover:border-[#52525B]'
                        }`}
                      >
                        <img
                          src={move.image}
                          alt={move.label}
                          referrerPolicy="no-referrer"
                          className="camera-move-preview h-full w-full object-cover"
                          style={{
                            animation:
                              MOVEMENT_ANIMATIONS[move.id] ?? 'cam-pov 4s ease-in-out infinite',
                          }}
                        />

                        {/* Subtle bottom darkening on hover so pill pops cleanly */}
                        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent opacity-0 transition-opacity duration-200 group-hover:opacity-100" />

                        {/* Selected badge in top-right */}
                        {isAdded && (
                          <span className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-[#DDF900] text-[#09090B]">
                            <Check className="h-3 w-3" strokeWidth={2.5} />
                          </span>
                        )}

                        {/* Acid-lime Put on prompt pill button on hover */}
                        <span
                          className={`absolute bottom-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full px-3 py-1 text-[11px] font-bold transition-all duration-200 ${
                            isJustAdded
                              ? 'translate-y-0 bg-[#DDF900] text-[#09090B] opacity-100'
                              : 'translate-y-2 bg-[#DDF900] text-[#09090B] opacity-0 group-hover:translate-y-0 group-hover:opacity-100'
                          }`}
                        >
                          {isJustAdded ? (
                            <span className="inline-flex items-center gap-1">
                              <Check className="h-3 w-3" strokeWidth={2.5} />
                              Added
                            </span>
                          ) : (
                            'Put on prompt'
                          )}
                        </span>
                      </button>

                      <span className="text-center text-[12px] font-medium text-white">
                        {move.label}
                      </span>
                    </div>
                  );
                })}
              </div>

              {filteredMovements.length === 0 && (
                <p className="py-10 text-center text-[13px] text-[#71717A]">
                  No camera moves match “{searchQuery}”.
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </CinemaModalShell>
  );
}
