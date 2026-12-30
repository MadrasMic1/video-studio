import {Activity, ChevronLeft, ChevronRight, Clapperboard, Clock} from 'lucide-react';
import {useEffect, useState} from 'react';
import {CINEMA_IMAGES} from '../../data/cinemaPresets';
import {FilmSetupState} from '../../types/studio';
import {CinemaModalShell} from './CinemaModalShell';

interface FilmSetupModalProps {
  isOpen: boolean;
  value: FilmSetupState;
  onChange: (next: FilmSetupState) => void;
  onClose: () => void;
  onResetAll: () => void;
}

type FilmTab = 'genre' | 'era' | 'tempo';

interface GenreOption {
  id: string;
  title: string;
  image: string;
}

interface EraOption {
  id: string;
  label: string;
  image: string;
  filter: string;
}

interface TempoOption {
  id: 'Chaotic' | 'Dynamic' | 'Calm';
  label: string;
  segments: number;
  intervalMs: number;
  image: string;
}

const GENRE_CARDS: GenreOption[] = [
  {id: 'General', title: 'General', image: CINEMA_IMAGES.architecture},
  {id: 'Epic', title: 'Epic', image: CINEMA_IMAGES.coastal},
  {id: 'Sci-Fi', title: 'Sci-Fi', image: CINEMA_IMAGES.scifi},
  {id: 'Noir', title: 'Noir', image: CINEMA_IMAGES.noir},
  {id: 'Drama', title: 'Drama', image: CINEMA_IMAGES.goldenWindow},
  {id: 'Action', title: 'Action', image: CINEMA_IMAGES.coupe},
];

const ERA_ITEMS: EraOption[] = [
  {id: 'Auto', label: 'Auto', image: CINEMA_IMAGES.architecture, filter: 'none'},
  {
    id: '1960s',
    label: '1960s',
    image: CINEMA_IMAGES.noir,
    filter: 'grayscale(0.9) contrast(1.12)',
  },
  {
    id: '1980s',
    label: '1980s',
    image: CINEMA_IMAGES.coupe,
    filter: 'contrast(1.08) saturate(0.85) sepia(0.18)',
  },
  {
    id: '1990s',
    label: '1990s',
    image: CINEMA_IMAGES.portrait,
    filter: 'contrast(1.05) saturate(0.72)',
  },
  {
    id: '2000s',
    label: '2000s',
    image: CINEMA_IMAGES.goldenWindow,
    filter: 'contrast(1.1) saturate(0.9)',
  },
  {
    id: '2020s',
    label: '2020s',
    image: CINEMA_IMAGES.monolith,
    filter: 'contrast(1.02) saturate(0.92)',
  },
  {
    id: 'Future',
    label: 'Future',
    image: CINEMA_IMAGES.scifi,
    filter: 'contrast(1.14) saturate(0.65)',
  },
];

const TEMPO_CARDS: TempoOption[] = [
  {
    id: 'Chaotic',
    label: 'Chaotic',
    segments: 10,
    intervalMs: 240,
    image: CINEMA_IMAGES.coupe,
  },
  {
    id: 'Dynamic',
    label: 'Dynamic',
    segments: 7,
    intervalMs: 420,
    image: CINEMA_IMAGES.noir,
  },
  {
    id: 'Calm',
    label: 'Calm',
    segments: 3,
    intervalMs: 900,
    image: CINEMA_IMAGES.monolith,
  },
];

function TempoPacingBar({
  segments,
  intervalMs,
  active,
}: {
  segments: number;
  intervalMs: number;
  active: boolean;
}) {
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (!active) {
      setStep(0);
      return;
    }
    const id = window.setInterval(() => {
      setStep((prev) => (prev + 1) % segments);
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [active, segments, intervalMs]);

  return (
    <div className="flex w-full items-center gap-1" aria-hidden="true">
      {Array.from({length: segments}).map((_, idx) => {
        const filled = active ? idx <= step : idx === 0;
        return (
          <span
            key={idx}
            className="h-1 flex-1 overflow-hidden rounded-full bg-white/20"
          >
            <span
              className="block h-full w-full rounded-full transition-opacity duration-150"
              style={{
                backgroundColor: '#DDF900',
                opacity: filled ? 1 : 0,
              }}
            />
          </span>
        );
      })}
    </div>
  );
}

export function FilmSetupModal({
  isOpen,
  value,
  onChange,
  onClose,
  onResetAll,
}: FilmSetupModalProps) {
  const [activeTab, setActiveTab] = useState<FilmTab>('genre');

  const genreIndex = Math.max(
    0,
    GENRE_CARDS.findIndex((g) => g.id === value.genre),
  );
  const prevGenre = GENRE_CARDS[(genreIndex - 1 + GENRE_CARDS.length) % GENRE_CARDS.length];
  const currentGenre = GENRE_CARDS[genreIndex];
  const nextGenre = GENRE_CARDS[(genreIndex + 1) % GENRE_CARDS.length];

  const eraIndex = Math.max(
    0,
    ERA_ITEMS.findIndex((e) => e.id === value.era),
  );
  const prevEra = ERA_ITEMS[(eraIndex - 1 + ERA_ITEMS.length) % ERA_ITEMS.length];
  const currentEra = ERA_ITEMS[eraIndex];
  const nextEra = ERA_ITEMS[(eraIndex + 1) % ERA_ITEMS.length];

  const foundTempoIdx = TEMPO_CARDS.findIndex((t) => t.id === value.tempo);
  const tempoIndex = foundTempoIdx >= 0 ? foundTempoIdx : 1;
  const prevTempo = TEMPO_CARDS[(tempoIndex - 1 + TEMPO_CARDS.length) % TEMPO_CARDS.length];
  const currentTempo = TEMPO_CARDS[tempoIndex];
  const nextTempo = TEMPO_CARDS[(tempoIndex + 1) % TEMPO_CARDS.length];

  const cycleGenre = (dir: -1 | 1) => {
    const nextIdx = (genreIndex + dir + GENRE_CARDS.length) % GENRE_CARDS.length;
    onChange({...value, genre: GENRE_CARDS[nextIdx].id});
  };

  const cycleEra = (dir: -1 | 1) => {
    const nextIdx = (eraIndex + dir + ERA_ITEMS.length) % ERA_ITEMS.length;
    onChange({...value, era: ERA_ITEMS[nextIdx].id});
  };

  const cycleTempo = (dir: -1 | 1) => {
    const nextIdx = (tempoIndex + dir + TEMPO_CARDS.length) % TEMPO_CARDS.length;
    onChange({...value, tempo: TEMPO_CARDS[nextIdx].id});
  };

  const sidebarTabs: {id: FilmTab; label: string; icon: typeof Clapperboard; customized: boolean}[] = [
    {id: 'genre', label: 'Genre', icon: Clapperboard, customized: value.genre !== 'General'},
    {id: 'era', label: 'Era', icon: Clock, customized: value.era !== 'Auto'},
    {id: 'tempo', label: 'Tempo', icon: Activity, customized: value.tempo !== 'Auto'},
  ];

  const RULER_TICKS = 49;
  const centerTick = Math.floor(RULER_TICKS / 2);

  return (
    <CinemaModalShell
      isOpen={isOpen}
      onClose={onClose}
      onResetAll={onResetAll}
      title="Film setup"
      maxWidthClass="max-w-[960px]"
    >
      <div className="flex min-h-[500px] flex-col md:flex-row">
        {/* Left Sidebar: Genre / Era / Tempo */}
        <aside className="flex shrink-0 gap-1.5 border-b border-[#27272A] p-4 md:w-52 md:flex-col md:border-b-0 md:border-r">
          {sidebarTabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center justify-between gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-[13px] font-medium transition-colors ${
                  active
                    ? 'bg-[#1F1F23] text-white'
                    : 'text-[#A1A1AA] hover:bg-[#1A1A1D] hover:text-[#F4F4F5]'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                  <span>{tab.label}</span>
                </span>
                {tab.customized && (
                  <span
                    className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#DDF900]"
                    aria-label={`${tab.label} customized`}
                  />
                )}
              </button>
            );
          })}
        </aside>

        {/* Main Content Area */}
        <div className="relative flex min-w-0 flex-1 flex-col items-center justify-between overflow-hidden px-6 py-7">
          {/* 1. GENRE TAB */}
          {activeTab === 'genre' && (
            <div className="flex w-full flex-1 flex-col items-center justify-between">
              <div className="text-center">
                <h3 className="text-[22px] font-bold tracking-[-0.02em] text-white">
                  Select genre
                </h3>
                <p className="mt-1 text-[13px] text-[#71717A]">
                  Story conventions the model should follow
                </p>
              </div>

              {/* Arched curved semi-circular subtle border + 3-card fan */}
              <div className="relative my-6 flex w-full items-center justify-center py-4">
                <svg
                  className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2"
                  viewBox="0 0 800 220"
                  fill="none"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <path
                    d="M -20 210 Q 400 -40 820 210"
                    stroke="#27272A"
                    strokeWidth="1.25"
                  />
                </svg>

                <div className="relative z-10 flex w-full items-center justify-center gap-5 sm:gap-8">
                  {/* Left peeking tilted card */}
                  <button
                    type="button"
                    onClick={() => onChange({...value, genre: prevGenre.id})}
                    aria-label={`Select ${prevGenre.title} genre`}
                    className="hidden h-[220px] w-[170px] shrink-0 translate-y-6 -rotate-6 overflow-hidden rounded-2xl border border-[#27272A] bg-[#1A1A1D] opacity-65 transition-all duration-200 hover:opacity-90 sm:block"
                  >
                    <img
                      src={prevGenre.image}
                      alt={prevGenre.title}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  </button>

                  {/* Center active large card */}
                  <div className="relative h-[280px] w-[260px] shrink-0 overflow-hidden rounded-2xl border border-white/25 bg-[#1A1A1D] shadow-2xl sm:h-[296px] sm:w-[300px]">
                    <img
                      src={currentGenre.image}
                      alt={currentGenre.title}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent p-4 pt-12">
                      <span className="text-[16px] font-bold tracking-[-0.01em] text-white">
                        {currentGenre.title}
                      </span>
                    </div>
                  </div>

                  {/* Right peeking tilted card */}
                  <button
                    type="button"
                    onClick={() => onChange({...value, genre: nextGenre.id})}
                    aria-label={`Select ${nextGenre.title} genre`}
                    className="hidden h-[220px] w-[170px] shrink-0 translate-y-6 rotate-6 overflow-hidden rounded-2xl border border-[#27272A] bg-[#1A1A1D] opacity-65 transition-all duration-200 hover:opacity-90 sm:block"
                  >
                    <img
                      src={nextGenre.image}
                      alt={nextGenre.title}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  </button>
                </div>
              </div>

              {/* Bottom Controls: <  [ Active Genre Pill ]  > */}
              <div className="flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => cycleGenre(-1)}
                  aria-label="Previous genre"
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-[#27272A] bg-[#1A1A1D] text-[#F4F4F5] transition-colors hover:border-[#52525B] hover:bg-[#222226]"
                >
                  <ChevronLeft className="h-4 w-4" strokeWidth={2} />
                </button>

                <div className="min-w-[132px] rounded-full border border-[#27272A] bg-[#1A1A1D] px-6 py-2 text-center text-[13px] font-semibold text-white">
                  {currentGenre.title}
                </div>

                <button
                  type="button"
                  onClick={() => cycleGenre(1)}
                  aria-label="Next genre"
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-[#27272A] bg-[#1A1A1D] text-[#F4F4F5] transition-colors hover:border-[#52525B] hover:bg-[#222226]"
                >
                  <ChevronRight className="h-4 w-4" strokeWidth={2} />
                </button>
              </div>
            </div>
          )}

          {/* 2. ERA TAB */}
          {activeTab === 'era' && (
            <div className="flex w-full flex-1 flex-col items-center justify-between">
              <div className="text-center">
                <h3 className="text-[22px] font-bold tracking-[-0.02em] text-white">
                  Select era
                </h3>
                <p className="mt-1 text-[13px] text-[#71717A]">
                  The period the film belongs to
                </p>
              </div>

              {/* Single Large Centered Preview Card */}
              <div className="relative my-6 h-[270px] w-full max-w-[440px] overflow-hidden rounded-2xl border border-[#27272A] bg-[#1A1A1D] shadow-2xl sm:h-[290px]">
                <img
                  key={currentEra.id}
                  src={currentEra.image}
                  alt={`${currentEra.label} era preview`}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover transition-all duration-300"
                  style={{filter: currentEra.filter}}
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent px-4 py-3">
                  <span className="font-mono text-[12px] font-medium text-[#DDF900]">
                    {currentEra.label}
                  </span>
                </div>
              </div>

              {/* Bottom Timeline Scrubber */}
              <div className="w-full max-w-[520px] space-y-4">
                {/* Horizontal Tick-Mark Ruler */}
                <div
                  className="flex h-7 items-center justify-between px-1"
                  aria-hidden="true"
                >
                  {Array.from({length: RULER_TICKS}).map((_, idx) => {
                    const isCenter = idx === centerTick;
                    const isMajor = idx % 6 === 0;
                    return (
                      <span
                        key={idx}
                        className="rounded-full transition-colors"
                        style={{
                          width: isCenter ? '2px' : '1px',
                          height: isCenter ? '26px' : isMajor ? '14px' : '8px',
                          backgroundColor: isCenter ? '#DDF900' : isMajor ? '#52525B' : '#27272A',
                        }}
                      />
                    );
                  })}
                </div>

                {/* Era Labels + Arrow Controls */}
                <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onChange({...value, era: prevEra.id})}
                    className="truncate text-right font-mono text-[13px] font-medium text-[#71717A] transition-colors hover:text-[#F4F4F5]"
                  >
                    {prevEra.label}
                  </button>

                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => cycleEra(-1)}
                      aria-label="Previous era"
                      className="flex h-9 w-9 items-center justify-center rounded-full border border-[#27272A] bg-[#1A1A1D] text-[#F4F4F5] transition-colors hover:border-[#52525B] hover:bg-[#222226]"
                    >
                      <ChevronLeft className="h-4 w-4" strokeWidth={2} />
                    </button>

                    <span className="min-w-[88px] text-center font-mono text-[20px] font-bold tracking-[-0.02em] text-[#DDF900]">
                      {currentEra.label}
                    </span>

                    <button
                      type="button"
                      onClick={() => cycleEra(1)}
                      aria-label="Next era"
                      className="flex h-9 w-9 items-center justify-center rounded-full border border-[#27272A] bg-[#1A1A1D] text-[#F4F4F5] transition-colors hover:border-[#52525B] hover:bg-[#222226]"
                    >
                      <ChevronRight className="h-4 w-4" strokeWidth={2} />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => onChange({...value, era: nextEra.id})}
                    className="truncate text-left font-mono text-[13px] font-medium text-[#71717A] transition-colors hover:text-[#F4F4F5]"
                  >
                    {nextEra.label}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 3. TEMPO TAB */}
          {activeTab === 'tempo' && (
            <div className="flex w-full flex-1 flex-col items-center justify-between">
              <div className="text-center">
                <h3 className="text-[22px] font-bold tracking-[-0.02em] text-white">
                  Select tempo
                </h3>
                <p className="mt-1 text-[13px] text-[#71717A]">
                  Pacing of the montage
                </p>
              </div>

              {/* Flat Horizontal 3-Card Carousel */}
              <div className="my-6 flex w-full items-center justify-center gap-4 sm:gap-6">
                {/* Left peeking card */}
                <button
                  type="button"
                  onClick={() => onChange({...value, tempo: prevTempo.id})}
                  aria-label={`Select ${prevTempo.label} tempo`}
                  className="relative hidden h-[200px] w-[155px] shrink-0 overflow-hidden rounded-2xl border border-[#27272A] bg-[#1A1A1D] opacity-60 transition-opacity duration-200 hover:opacity-90 sm:block"
                >
                  <img
                    src={prevTempo.image}
                    alt={prevTempo.label}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent p-3 pt-8">
                    <TempoPacingBar
                      segments={prevTempo.segments}
                      intervalMs={prevTempo.intervalMs}
                      active={false}
                    />
                  </div>
                </button>

                {/* Center active large card */}
                <button
                  type="button"
                  onClick={() => onChange({...value, tempo: currentTempo.id})}
                  className="relative h-[270px] w-[260px] shrink-0 overflow-hidden rounded-2xl border border-white/25 bg-[#1A1A1D] text-left shadow-2xl sm:h-[285px] sm:w-[330px]"
                >
                  <img
                    src={currentTempo.image}
                    alt={currentTempo.label}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent p-4 pt-12">
                    <div className="mb-2.5 flex items-baseline justify-between">
                      <span className="text-[15px] font-bold text-white">
                        {currentTempo.label}
                      </span>
                      <span className="font-mono text-[10px] text-[#A1A1AA]">
                        {currentTempo.segments} cuts
                      </span>
                    </div>
                    <TempoPacingBar
                      segments={currentTempo.segments}
                      intervalMs={currentTempo.intervalMs}
                      active={isOpen && activeTab === 'tempo'}
                    />
                  </div>
                </button>

                {/* Right peeking card */}
                <button
                  type="button"
                  onClick={() => onChange({...value, tempo: nextTempo.id})}
                  aria-label={`Select ${nextTempo.label} tempo`}
                  className="relative hidden h-[200px] w-[155px] shrink-0 overflow-hidden rounded-2xl border border-[#27272A] bg-[#1A1A1D] opacity-60 transition-opacity duration-200 hover:opacity-90 sm:block"
                >
                  <img
                    src={nextTempo.image}
                    alt={nextTempo.label}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent p-3 pt-8">
                    <TempoPacingBar
                      segments={nextTempo.segments}
                      intervalMs={nextTempo.intervalMs}
                      active={false}
                    />
                  </div>
                </button>
              </div>

              {/* Bottom Controls: <  [ Active Tempo Pill ]  > */}
              <div className="flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => cycleTempo(-1)}
                  aria-label="Previous tempo"
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-[#27272A] bg-[#1A1A1D] text-[#F4F4F5] transition-colors hover:border-[#52525B] hover:bg-[#222226]"
                >
                  <ChevronLeft className="h-4 w-4" strokeWidth={2} />
                </button>

                <div className="min-w-[132px] rounded-full border border-[#27272A] bg-[#1A1A1D] px-6 py-2 text-center text-[13px] font-semibold text-white">
                  {currentTempo.label}
                </div>

                <button
                  type="button"
                  onClick={() => cycleTempo(1)}
                  aria-label="Next tempo"
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-[#27272A] bg-[#1A1A1D] text-[#F4F4F5] transition-colors hover:border-[#52525B] hover:bg-[#222226]"
                >
                  <ChevronRight className="h-4 w-4" strokeWidth={2} />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </CinemaModalShell>
  );
}
