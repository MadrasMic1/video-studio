import {
  AtSign,
  Check,
  ChevronRight,
  Clock,
  Gem,
  Image as ImageIcon,
  Minus,
  Plus,
  RectangleHorizontal,
  Scan,
  Sparkles,
  UserPlus,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {ChangeEvent, useEffect, useRef, useState} from 'react';
import {
  CINEMA_IMAGES,
  PRO_ASPECT_RATIOS,
  PRO_IMAGE_MODELS,
  PRO_IMAGE_RESOLUTIONS,
  PRO_VIDEO_DURATIONS,
  PRO_VIDEO_MODELS,
  PRO_VIDEO_RESOLUTIONS,
} from '../../data/cinemaPresets';
import {
  CameraConfigState,
  ColorPalettePreset,
  ElementCategory,
  ElementSourceTab,
  FilmSetupState,
  InputMode,
  LightingPreset,
  ProModalType,
  RegistryModel,
} from '../../types/studio';

interface ProComposerDockProps {
  mode: InputMode;
  onModeChange: (mode: InputMode) => void;
  prompt: string;
  onPromptChange: (prompt: string) => void;
  videoModel: string;
  onVideoModelChange: (model: string) => void;
  imageModel: string;
  onImageModelChange: (model: string) => void;
  videoResolution: string;
  onVideoResolutionChange: (res: string) => void;
  imageResolution: string;
  onImageResolutionChange: (res: string) => void;
  aspectRatio: string;
  onAspectRatioChange: (ar: string) => void;
  duration: string;
  onDurationChange: (dur: string) => void;
  audioOn: boolean;
  onToggleAudio: () => void;
  batchCount: number;
  onBatchCountChange: (count: number) => void;
  activeReferencesCount: number;
  filmSetup: FilmSetupState;
  camera: CameraConfigState;
  selectedPalette: ColorPalettePreset | null;
  selectedLighting: LightingPreset | null;
  isGenerating: boolean;
  onOpenModal: (
    modal: Exclude<ProModalType, null>,
    initialCategory?: ElementCategory,
    initialSourceTab?: ElementSourceTab,
  ) => void;
  onUploadReferenceFile: (file: File) => void;
  onGenerate: () => void;
  videoRegistryModels?: RegistryModel[];
  imageRegistryModels?: RegistryModel[];
}

function cycleOption(options: string[], current: string): string {
  const idx = options.indexOf(current);
  return options[(idx + 1) % options.length];
}

function FilmSetupBadgeIcon() {
  return (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-[8px] border border-[#3F3F46]/60 bg-gradient-to-b from-[#E4E4E7] via-[#C4C4C8] to-[#8C8C92]">
      <svg width="26" height="22" viewBox="0 0 26 22" fill="none" aria-hidden="true">
        <rect x="2.5" y="2.5" width="2.4" height="3.2" rx="0.8" fill="#52525B" />
        <rect x="2.5" y="9.4" width="2.4" height="3.2" rx="0.8" fill="#52525B" />
        <rect x="2.5" y="16.3" width="2.4" height="3.2" rx="0.8" fill="#52525B" />
        <rect x="21.1" y="2.5" width="2.4" height="3.2" rx="0.8" fill="#52525B" />
        <rect x="21.1" y="9.4" width="2.4" height="3.2" rx="0.8" fill="#52525B" />
        <rect x="21.1" y="16.3" width="2.4" height="3.2" rx="0.8" fill="#52525B" />
        <rect x="7" y="4" width="12" height="14" rx="1.5" fill="white" fillOpacity="0.32" />
      </svg>
    </span>
  );
}

function CameraLensBadgeIcon() {
  return (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border border-[#2E2E34] bg-[#141418]">
      <svg width="26" height="26" viewBox="0 0 26 26" fill="none" aria-hidden="true">
        <circle cx="13" cy="13" r="10.5" fill="#18181D" stroke="#3F3F46" strokeWidth="1.2" />
        <circle cx="13" cy="13" r="7.2" fill="#0F0F13" stroke="#52525B" strokeWidth="1.1" />
        <circle cx="13" cy="13" r="4.2" fill="#1E293B" stroke="#64748B" strokeWidth="0.9" />
        <circle cx="11.5" cy="11.2" r="1.3" fill="#CBD5E1" fillOpacity="0.8" />
        <circle cx="14.6" cy="14.8" r="0.7" fill="#94A3B8" fillOpacity="0.65" />
      </svg>
    </span>
  );
}

function LightingPanelBadgeIcon() {
  return (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border border-[#2E2E34] bg-[#141418]">
      <svg width="26" height="26" viewBox="0 0 26 26" fill="none" aria-hidden="true">
        <path d="M13 18.5V22.5M9.5 22.5H16.5" stroke="#52525B" strokeWidth="1.4" strokeLinecap="round" />
        <path d="M6.5 8.5L19.5 6V16L6.5 18.5V8.5Z" fill="#27272A" stroke="#52525B" strokeWidth="1" />
        <path d="M8.5 9.8L18 7.8V14.8L8.5 16.8V9.8Z" fill="#93A3B8" fillOpacity="0.85" />
      </svg>
    </span>
  );
}

export function ProComposerDock({
  mode,
  onModeChange,
  prompt,
  onPromptChange,
  videoModel,
  onVideoModelChange,
  imageModel,
  onImageModelChange,
  videoResolution,
  onVideoResolutionChange,
  imageResolution,
  onImageResolutionChange,
  aspectRatio,
  onAspectRatioChange,
  duration,
  onDurationChange,
  audioOn,
  onToggleAudio,
  batchCount,
  onBatchCountChange,
  activeReferencesCount,
  filmSetup,
  camera,
  selectedPalette,
  selectedLighting,
  isGenerating,
  onOpenModal,
  onUploadReferenceFile,
  onGenerate,
  videoRegistryModels,
  imageRegistryModels,
}: ProComposerDockProps) {
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const controlsMenuRef = useRef<HTMLDivElement>(null);
  const [openMenu, setOpenMenu] = useState<'model' | 'imageModel' | 'quality' | null>(null);
  const isVideo = mode === InputMode.Video;

  useEffect(() => {
    if (!openMenu) return;
    const handleOutside = (e: MouseEvent) => {
      if (controlsMenuRef.current && !controlsMenuRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [openMenu]);

  const filmSummary =
    filmSetup.genre === 'General' && filmSetup.era === 'Auto' && filmSetup.tempo === 'Auto'
      ? 'Auto'
      : [
          filmSetup.genre !== 'General' ? filmSetup.genre : '',
          filmSetup.era !== 'Auto' ? filmSetup.era : '',
          filmSetup.tempo !== 'Auto' ? filmSetup.tempo : '',
        ]
          .filter(Boolean)
          .join(' · ');

  const cameraParts = [
    camera.camera !== 'Auto' ? camera.camera : '',
    camera.lens !== 'Auto' ? camera.lens : '',
  ].filter(Boolean);
  const cameraSummary =
    cameraParts.length > 0
      ? cameraParts.join(' • ')
      : camera.aperture !== 'Auto'
        ? camera.aperture
        : 'Auto';

  const colorSummary = selectedPalette ? selectedPalette.name : 'Auto';
  const lightingSummary =
    selectedLighting && selectedLighting.id !== 'auto' ? selectedLighting.name : 'Auto';

  const defaultPaletteSwatches = ['#78716C', '#A16207', '#65A30D', '#3F3F46'];
  const creditEstimate = isVideo ? batchCount * 80 : 12;

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onUploadReferenceFile(file);
    e.target.value = '';
  };

  return (
    <div className="relative mx-auto flex w-full max-w-[900px] flex-col items-stretch gap-2.5 lg:flex-row lg:items-end">
      {/* Hidden quick upload input */}
      <input
        ref={uploadInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={handleFileChange}
      />

      {/* Left Vertical Mode Toggle Capsule */}
      <div
        role="group"
        aria-label="Composer mode"
        className="flex shrink-0 flex-row gap-1 rounded-[26px] border border-[#222225] bg-[#141416] p-1.5 lg:w-[70px] lg:flex-col"
      >
        <button
          type="button"
          onClick={() => onModeChange(InputMode.Image)}
          aria-pressed={!isVideo}
          className={`flex flex-1 flex-col items-center justify-center gap-1 whitespace-nowrap rounded-[20px] px-2.5 py-2 text-[10.5px] font-semibold transition-colors lg:py-2.5 ${
            !isVideo
              ? 'bg-[#252529] text-white'
              : 'text-[#71717A] hover:text-[#D4D4D8]'
          }`}
        >
          <ImageIcon className="h-3.5 w-3.5" strokeWidth={1.75} />
          <span>Image</span>
        </button>
        <button
          type="button"
          onClick={() => onModeChange(InputMode.Video)}
          aria-pressed={isVideo}
          className={`flex flex-1 flex-col items-center justify-center gap-1 whitespace-nowrap rounded-[20px] px-2.5 py-2 text-[10.5px] font-semibold transition-colors lg:py-2.5 ${
            isVideo
              ? 'bg-[#252529] text-white'
              : 'text-[#71717A] hover:text-[#D4D4D8]'
          }`}
        >
          <Video className="h-3.5 w-3.5" strokeWidth={1.85} />
          <span>Video</span>
        </button>
      </div>

      {/* Main Compact Nested Composer Shell */}
      <div className="min-w-0 flex-1 rounded-[22px] border border-[#222225] bg-[#121214] p-2 shadow-2xl">
        {isVideo ? (
          /* ===================== VIDEO MODE (MATCHING REFERENCE) ===================== */
          <div className="space-y-2">
            {/* Top Row: 5 Compact Config Pills */}
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-5">
              {/* 1. References */}
              <button
                type="button"
                onClick={() => onOpenModal('elements', 'all')}
                className={`flex h-[48px] items-center gap-2 rounded-[13px] px-2 text-left transition-colors ${
                  activeReferencesCount > 0
                    ? 'border border-white/80 bg-[#1B1B1F]'
                    : 'border border-[#242428] bg-[#19191C] hover:border-[#3A3A40] hover:bg-[#1F1F23]'
                }`}
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border border-[#2E2E34] bg-[#141418] text-[#A1A1AA]">
                  <Plus className="h-3.5 w-3.5" strokeWidth={1.8} />
                </span>
                <div className="min-w-0">
                  <span className="block truncate text-[10px] font-medium leading-tight text-[#71717A]">
                    References
                  </span>
                  <span className="mt-0.5 block truncate font-mono text-[12px] font-bold leading-tight tabular-nums text-[#F4F4F5]">
                    {activeReferencesCount}/50
                  </span>
                </div>
              </button>

              {/* 2. Film setup */}
              <button
                type="button"
                onClick={() => onOpenModal('filmSetup')}
                className={`flex h-[48px] items-center gap-2 rounded-[13px] px-2 text-left transition-colors ${
                  filmSummary !== 'Auto'
                    ? 'border border-white/80 bg-[#1B1B1F]'
                    : 'border border-[#242428] bg-[#19191C] hover:border-[#3A3A40] hover:bg-[#1F1F23]'
                }`}
              >
                <FilmSetupBadgeIcon />
                <div className="min-w-0">
                  <span className="block truncate text-[10px] font-medium leading-tight text-[#71717A]">
                    Film setup
                  </span>
                  <span className="mt-0.5 block truncate text-[12px] font-bold leading-tight text-[#F4F4F5]">
                    {filmSummary}
                  </span>
                </div>
              </button>

              {/* 3. Camera */}
              <button
                type="button"
                onClick={() => onOpenModal('camera')}
                className={`flex h-[48px] items-center gap-2 rounded-[13px] px-2 text-left transition-colors ${
                  cameraSummary !== 'Auto' || camera.movements.length > 0
                    ? 'border border-white/80 bg-[#1B1B1F]'
                    : 'border border-[#242428] bg-[#19191C] hover:border-[#3A3A40] hover:bg-[#1F1F23]'
                }`}
              >
                <CameraLensBadgeIcon />
                <div className="min-w-0">
                  <span className="block truncate text-[10px] font-medium leading-tight text-[#71717A]">
                    Camera
                  </span>
                  <span className="mt-0.5 block truncate text-[12px] font-bold leading-tight text-[#F4F4F5]">
                    {cameraSummary}
                  </span>
                </div>
              </button>

              {/* 4. Color palette */}
              <button
                type="button"
                onClick={() => onOpenModal('colorPalette')}
                className={`flex h-[48px] items-center gap-2 rounded-[13px] px-2 text-left transition-colors ${
                  selectedPalette
                    ? 'border border-white/80 bg-[#1B1B1F]'
                    : 'border border-[#242428] bg-[#19191C] hover:border-[#3A3A40] hover:bg-[#1F1F23]'
                }`}
              >
                <span className="flex h-8 w-8 shrink-0 overflow-hidden rounded-[8px] border border-[#2E2E34] bg-[#141418]">
                  <img
                    src={selectedPalette?.thumbnail ?? CINEMA_IMAGES.goldenWindow}
                    alt="Color palette"
                    referrerPolicy="no-referrer"
                    className="h-full w-6 object-cover"
                  />
                  <span className="flex h-full w-2 flex-col">
                    {(selectedPalette?.swatches.slice(0, 4) ?? defaultPaletteSwatches).map(
                      (hex, i) => (
                        <span key={i} className="w-full flex-1" style={{backgroundColor: hex}} />
                      ),
                    )}
                  </span>
                </span>
                <div className="min-w-0">
                  <span className="block truncate text-[10px] font-medium leading-tight text-[#71717A]">
                    Color palette
                  </span>
                  <span className="mt-0.5 block truncate text-[12px] font-bold leading-tight text-[#F4F4F5]">
                    {colorSummary}
                  </span>
                </div>
              </button>

              {/* 5. Lighting */}
              <button
                type="button"
                onClick={() => onOpenModal('lighting')}
                className={`col-span-2 flex h-[48px] items-center gap-2 rounded-[13px] px-2 text-left transition-colors sm:col-span-1 ${
                  lightingSummary !== 'Auto'
                    ? 'border border-white/80 bg-[#1B1B1F]'
                    : 'border border-[#242428] bg-[#19191C] hover:border-[#3A3A40] hover:bg-[#1F1F23]'
                }`}
              >
                {selectedLighting && selectedLighting.id !== 'auto' ? (
                  <img
                    src={selectedLighting.thumbnail}
                    alt={selectedLighting.name}
                    referrerPolicy="no-referrer"
                    className="h-8 w-8 shrink-0 rounded-[8px] border border-[#2E2E34] object-cover"
                  />
                ) : (
                  <LightingPanelBadgeIcon />
                )}
                <div className="min-w-0">
                  <span className="block truncate text-[10px] font-medium leading-tight text-[#71717A]">
                    Lighting
                  </span>
                  <span className="mt-0.5 block truncate text-[12px] font-bold leading-tight text-[#F4F4F5]">
                    {lightingSummary}
                  </span>
                </div>
              </button>
            </div>

            {/* Inner Elevated Prompt + Controls + GENERATE Card */}
            <div className="flex flex-col gap-3 rounded-[16px] border border-[#252529] bg-[#1B1B1F] px-3.5 py-2.5 md:flex-row md:items-center">
              <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
                <textarea
                  value={prompt}
                  onChange={(e) => onPromptChange(e.target.value)}
                  rows={2}
                  placeholder="Describe your scene - use @ to add characters & locations"
                  aria-label="Scene prompt"
                  className="min-h-[42px] w-full resize-none border-0 bg-transparent p-0 text-[13.5px] leading-snug text-[#F4F4F5] placeholder-[#6E6E76] focus:outline-none"
                />

                {/* Sleek Compact Bottom Controls Row */}
                <div ref={controlsMenuRef} className="flex flex-wrap items-center gap-1.5">
                  {/* Combined + | @ Pill */}
                  <div className="inline-flex h-[28px] items-center divide-x divide-[#323237] overflow-hidden rounded-[8px] border border-[#2D2D32] bg-[#242428]">
                    <button
                      type="button"
                      onClick={() => onOpenModal('elements', 'all', 'uploads')}
                      title="Open reference uploads"
                      aria-label="Open reference uploads"
                      className="flex h-full w-[28px] items-center justify-center text-[#D4D4D8] transition-colors hover:bg-[#2E2E33] hover:text-white"
                    >
                      <Plus className="h-3.5 w-3.5" strokeWidth={1.85} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenModal('elements', 'all', 'elements')}
                      title="Insert @Element"
                      aria-label="Open Elements picker"
                      className="flex h-full w-[28px] items-center justify-center text-[#D4D4D8] transition-colors hover:bg-[#2E2E33] hover:text-white"
                    >
                      <AtSign className="h-3.5 w-3.5" strokeWidth={1.8} />
                    </button>
                  </div>

                  {/* Frame / Camera focus icon */}
                  <button
                    type="button"
                    onClick={() => onOpenModal('camera')}
                    title="Camera setup"
                    aria-label="Camera setup"
                    className="flex h-[28px] w-[28px] items-center justify-center rounded-[8px] border border-[#2D2D32] bg-[#242428] text-[#D4D4D8] transition-colors hover:bg-[#2E2E33] hover:text-white"
                  >
                    <Scan className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </button>

                  {/* Open-source Video Model selector popover */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setOpenMenu((prev) => (prev === 'model' ? null : 'model'))}
                      aria-expanded={openMenu === 'model'}
                      aria-haspopup="listbox"
                      className={`inline-flex h-[28px] items-center gap-1.5 whitespace-nowrap rounded-[8px] border px-2.5 text-[11.5px] font-semibold text-[#F4F4F5] transition-colors hover:bg-[#2E2E33] ${
                        openMenu === 'model'
                          ? 'border-white/70 bg-[#2E2E33]'
                          : 'border-[#2D2D32] bg-[#242428]'
                      }`}
                    >
                      <svg width="13" height="10" viewBox="0 0 14 10" fill="none" aria-hidden="true">
                        <path
                          d="M1.5 7.5C3.2 2 5 2 5.6 5.2C6.2 8.2 8 8.2 9.4 4.2C10.2 2 11.4 3.4 12.5 6.8"
                          stroke="#DDF900"
                          strokeWidth="1.6"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                      <span>{videoModel}</span>
                      <ChevronRight
                        className={`h-3 w-3 text-[#71717A] transition-transform ${
                          openMenu === 'model' ? '-rotate-90 text-white' : ''
                        }`}
                        strokeWidth={2}
                      />
                    </button>

                    {openMenu === 'model' && (
                      <div
                        role="listbox"
                        aria-label="Open-source video models"
                        className="studio-scrollbar absolute bottom-full left-0 z-50 mb-2 max-h-[300px] w-[280px] overflow-y-auto rounded-xl border border-[#27272A] bg-[#141416] p-1.5 shadow-2xl"
                      >
                        <div className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-[#71717A]">
                          Open-Source Models
                        </div>
                        {videoRegistryModels && videoRegistryModels.length > 0
                          ? videoRegistryModels.map((m) => {
                              const isSelected = m.name === videoModel;
                              const isDisabled = !m.compatible;
                              return (
                                <button
                                  key={m.id}
                                  type="button"
                                  role="option"
                                  aria-selected={isSelected}
                                  aria-disabled={isDisabled}
                                  disabled={isDisabled}
                                  title={
                                    isDisabled
                                      ? m.disabled_reason ??
                                        `Requires ${m.min_vram_gb} GB VRAM / ${m.min_ram_gb} GB RAM`
                                      : m.notes ?? m.name
                                  }
                                  onClick={() => {
                                    if (isDisabled) return;
                                    onVideoModelChange(m.name);
                                    setOpenMenu(null);
                                  }}
                                  className={`flex w-full items-start justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-[12px] transition-colors ${
                                    isDisabled
                                      ? 'cursor-not-allowed text-[#52525B] opacity-50'
                                      : isSelected
                                        ? 'bg-[#252529] font-semibold text-white'
                                        : 'font-medium text-[#A1A1AA] hover:bg-[#1E1E22] hover:text-white'
                                  }`}
                                >
                                  <div className="min-w-0 flex-1">
                                    <span className="block truncate">{m.name}</span>
                                    {isDisabled ? (
                                      <span className="mt-0.5 block truncate text-[10px] text-[#71717A]">
                                        {m.disabled_reason ?? `Needs ${m.min_vram_gb}GB VRAM`}
                                      </span>
                                    ) : (
                                      m.recommended && (
                                        <span className="mt-0.5 block text-[10px] text-[#DDF900]/80">
                                          Recommended · {m.min_vram_gb}GB VRAM
                                        </span>
                                      )
                                    )}
                                  </div>
                                  {isSelected && !isDisabled && (
                                    <Check
                                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#DDF900]"
                                      strokeWidth={2.5}
                                    />
                                  )}
                                </button>
                              );
                            })
                          : PRO_VIDEO_MODELS.map((modelName) => {
                              const isSelected = modelName === videoModel;
                              return (
                                <button
                                  key={modelName}
                                  type="button"
                                  role="option"
                                  aria-selected={isSelected}
                                  onClick={() => {
                                    onVideoModelChange(modelName);
                                    setOpenMenu(null);
                                  }}
                                  className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-[12px] transition-colors ${
                                    isSelected
                                      ? 'bg-[#252529] font-semibold text-white'
                                      : 'font-medium text-[#A1A1AA] hover:bg-[#1E1E22] hover:text-white'
                                  }`}
                                >
                                  <span className="truncate">{modelName}</span>
                                  {isSelected && (
                                    <Check className="h-3.5 w-3.5 shrink-0 text-[#DDF900]" strokeWidth={2.5} />
                                  )}
                                </button>
                              );
                            })}
                      </div>
                    )}
                  </div>

                  {/* Quality / Resolution selector popover (strictly 480p / 720p / 1080p) */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setOpenMenu((prev) => (prev === 'quality' ? null : 'quality'))}
                      aria-expanded={openMenu === 'quality'}
                      aria-haspopup="listbox"
                      className={`inline-flex h-[28px] items-center gap-1 whitespace-nowrap rounded-[8px] border px-2.5 font-mono text-[11px] font-semibold text-[#E4E4E7] transition-colors hover:bg-[#2E2E33] ${
                        openMenu === 'quality'
                          ? 'border-white/70 bg-[#2E2E33]'
                          : 'border-[#2D2D32] bg-[#242428]'
                      }`}
                    >
                      <Gem className="h-3 w-3 text-[#A1A1AA]" strokeWidth={1.75} />
                      <span>{videoResolution}</span>
                    </button>

                    {openMenu === 'quality' && (
                      <div
                        role="listbox"
                        aria-label="Video quality"
                        className="absolute bottom-full left-0 z-50 mb-2 w-[132px] rounded-xl border border-[#27272A] bg-[#141416] p-1.5 shadow-2xl"
                      >
                        {PRO_VIDEO_RESOLUTIONS.map((res) => {
                          const isSelected = res === videoResolution;
                          return (
                            <button
                              key={res}
                              type="button"
                              role="option"
                              aria-selected={isSelected}
                              onClick={() => {
                                onVideoResolutionChange(res);
                                setOpenMenu(null);
                              }}
                              className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left font-mono text-[12px] transition-colors ${
                                isSelected
                                  ? 'bg-[#252529] font-bold text-white'
                                  : 'font-medium text-[#A1A1AA] hover:bg-[#1E1E22] hover:text-white'
                              }`}
                            >
                              <span>{res}</span>
                              {isSelected && (
                                <Check className="h-3.5 w-3.5 shrink-0 text-[#DDF900]" strokeWidth={2.5} />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Aspect ratio pill */}
                  <button
                    type="button"
                    onClick={() => onAspectRatioChange(cycleOption(PRO_ASPECT_RATIOS, aspectRatio))}
                    className="inline-flex h-[28px] items-center gap-1 whitespace-nowrap rounded-[8px] border border-[#2D2D32] bg-[#242428] px-2.5 font-mono text-[11px] font-semibold tabular-nums text-[#E4E4E7] transition-colors hover:bg-[#2E2E33]"
                  >
                    <RectangleHorizontal className="h-3.5 w-3.5 text-[#A1A1AA]" strokeWidth={1.75} />
                    <span>{aspectRatio}</span>
                  </button>

                  {/* Duration pill */}
                  <button
                    type="button"
                    onClick={() => onDurationChange(cycleOption(PRO_VIDEO_DURATIONS, duration))}
                    className="inline-flex h-[28px] items-center gap-1 whitespace-nowrap rounded-[8px] border border-[#2D2D32] bg-[#242428] px-2.5 font-mono text-[11px] font-semibold tabular-nums text-[#E4E4E7] transition-colors hover:bg-[#2E2E33]"
                  >
                    <Clock className="h-3 w-3 text-[#A1A1AA]" strokeWidth={1.75} />
                    <span>{duration}</span>
                  </button>

                  {/* Audio pill */}
                  <button
                    type="button"
                    onClick={onToggleAudio}
                    className="inline-flex h-[28px] items-center gap-1 whitespace-nowrap rounded-[8px] border border-[#2D2D32] bg-[#242428] px-2.5 text-[11px] font-semibold text-[#E4E4E7] transition-colors hover:bg-[#2E2E33]"
                  >
                    {audioOn ? (
                      <Volume2 className="h-3.5 w-3.5 text-[#D4D4D8]" strokeWidth={1.75} />
                    ) : (
                      <VolumeX className="h-3.5 w-3.5 text-[#71717A]" strokeWidth={1.75} />
                    )}
                    <span>{audioOn ? 'On' : 'Off'}</span>
                  </button>

                  {/* Batch counter pill */}
                  <div className="inline-flex h-[28px] items-center rounded-[8px] border border-[#2D2D32] bg-[#242428] font-mono text-[11px] font-semibold tabular-nums">
                    <button
                      type="button"
                      onClick={() => onBatchCountChange(Math.max(1, batchCount - 1))}
                      aria-label="Decrease batch count"
                      className="flex h-full w-6 items-center justify-center text-[#71717A] transition-colors hover:text-white"
                    >
                      <Minus className="h-3 w-3" strokeWidth={2} />
                    </button>
                    <span className="px-1">
                      <span className="text-white">{batchCount}</span>
                      <span className="text-[#71717A]">/4</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => onBatchCountChange(Math.min(4, batchCount + 1))}
                      aria-label="Increase batch count"
                      className="flex h-full w-6 items-center justify-center text-[#71717A] transition-colors hover:text-white"
                    >
                      <Plus className="h-3 w-3" strokeWidth={2} />
                    </button>
                  </div>
                </div>
              </div>

              {/* Compact Acid-Lime GENERATE Keycap Button */}
              <button
                type="button"
                onClick={onGenerate}
                disabled={isGenerating}
                className="flex h-[68px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-[14px] bg-[#E5FF00] px-6 text-[#09090B] shadow-[0_2px_0_0_#A3B800] transition-colors hover:bg-[#D7F000] active:translate-y-[1px] active:shadow-[0_1px_0_0_#A3B800] disabled:cursor-not-allowed disabled:opacity-60 md:min-w-[112px]"
              >
                <span className="text-[11px] font-extrabold uppercase tracking-[0.04em]">
                  {isGenerating ? 'BUSY...' : 'GENERATE'}
                </span>
                {!isGenerating && (
                  <span className="inline-flex items-center gap-1 font-mono text-[10.5px] font-bold tabular-nums text-[#09090B]/85">
                    <Sparkles className="h-2.5 w-2.5 fill-current" strokeWidth={1.75} />
                    ₹0
                  </span>
                )}
              </button>
            </div>
          </div>
        ) : (
          /* ===================== IMAGE MODE (STREAMLINED COMPACT) ===================== */
          <div className="flex flex-col gap-3 rounded-[16px] border border-[#252529] bg-[#1B1B1F] px-3.5 py-2.5 md:flex-row md:items-center">
            <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
              <textarea
                value={prompt}
                onChange={(e) => onPromptChange(e.target.value)}
                rows={2}
                placeholder="Describe what you want to create..."
                aria-label="Image prompt"
                className="min-h-[42px] w-full resize-none border-0 bg-transparent p-0 text-[13.5px] leading-snug text-[#F4F4F5] placeholder-[#6E6E76] focus:outline-none"
              />

              <div ref={controlsMenuRef} className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => uploadInputRef.current?.click()}
                  aria-label="Upload reference"
                  className="flex h-[28px] w-[28px] items-center justify-center rounded-[8px] border border-[#2D2D32] bg-[#242428] text-[#D4D4D8] hover:bg-[#2E2E33] hover:text-white"
                >
                  <Plus className="h-3.5 w-3.5" strokeWidth={1.85} />
                </button>

                <div className="relative">
                  <button
                    type="button"
                    onClick={() =>
                      setOpenMenu((prev) => (prev === 'imageModel' ? null : 'imageModel'))
                    }
                    aria-expanded={openMenu === 'imageModel'}
                    aria-haspopup="listbox"
                    className={`inline-flex h-[28px] items-center gap-1 whitespace-nowrap rounded-[8px] border px-2.5 text-[11.5px] font-semibold text-[#F4F4F5] hover:bg-[#2E2E33] ${
                      openMenu === 'imageModel'
                        ? 'border-white/70 bg-[#2E2E33]'
                        : 'border-[#2D2D32] bg-[#242428]'
                    }`}
                  >
                    <span>{imageModel}</span>
                    <ChevronRight
                      className={`h-3 w-3 text-[#71717A] transition-transform ${
                        openMenu === 'imageModel' ? '-rotate-90 text-white' : ''
                      }`}
                      strokeWidth={2}
                    />
                  </button>

                  {openMenu === 'imageModel' && (
                    <div
                      role="listbox"
                      aria-label="Open-source image models"
                      className="studio-scrollbar absolute bottom-full left-0 z-50 mb-2 max-h-[260px] w-[268px] overflow-y-auto rounded-xl border border-[#27272A] bg-[#141416] p-1.5 shadow-2xl"
                    >
                      <div className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-[#71717A]">
                        Image Models
                      </div>
                      {imageRegistryModels && imageRegistryModels.length > 0
                        ? imageRegistryModels.map((m) => {
                            const isSelected = m.name === imageModel;
                            const isDisabled = !m.compatible;
                            return (
                              <button
                                key={m.id}
                                type="button"
                                role="option"
                                aria-selected={isSelected}
                                aria-disabled={isDisabled}
                                disabled={isDisabled}
                                title={
                                  isDisabled
                                    ? m.disabled_reason ??
                                      `Requires ${m.min_vram_gb} GB VRAM / ${m.min_ram_gb} GB RAM`
                                    : m.notes ?? m.name
                                }
                                onClick={() => {
                                  if (isDisabled) return;
                                  onImageModelChange(m.name);
                                  setOpenMenu(null);
                                }}
                                className={`flex w-full items-start justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-[12px] transition-colors ${
                                  isDisabled
                                    ? 'cursor-not-allowed text-[#52525B] opacity-50'
                                    : isSelected
                                      ? 'bg-[#252529] font-semibold text-white'
                                      : 'font-medium text-[#A1A1AA] hover:bg-[#1E1E22] hover:text-white'
                                }`}
                              >
                                <div className="min-w-0 flex-1">
                                  <span className="block truncate">{m.name}</span>
                                  {isDisabled ? (
                                    <span className="mt-0.5 block truncate text-[10px] text-[#71717A]">
                                      {m.disabled_reason ?? `Needs ${m.min_vram_gb}GB VRAM`}
                                    </span>
                                  ) : (
                                    m.recommended && (
                                      <span className="mt-0.5 block text-[10px] text-[#DDF900]/80">
                                        Recommended · {m.min_vram_gb}GB VRAM
                                      </span>
                                    )
                                  )}
                                </div>
                                {isSelected && !isDisabled && (
                                  <Check
                                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#DDF900]"
                                    strokeWidth={2.5}
                                  />
                                )}
                              </button>
                            );
                          })
                        : PRO_IMAGE_MODELS.map((modelName) => {
                            const isSelected = modelName === imageModel;
                            return (
                              <button
                                key={modelName}
                                type="button"
                                role="option"
                                aria-selected={isSelected}
                                onClick={() => {
                                  onImageModelChange(modelName);
                                  setOpenMenu(null);
                                }}
                                className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-[12px] transition-colors ${
                                  isSelected
                                    ? 'bg-[#252529] font-semibold text-white'
                                    : 'font-medium text-[#A1A1AA] hover:bg-[#1E1E22] hover:text-white'
                                }`}
                              >
                                <span className="truncate">{modelName}</span>
                                {isSelected && (
                                  <Check
                                    className="h-3.5 w-3.5 shrink-0 text-[#DDF900]"
                                    strokeWidth={2.5}
                                  />
                                )}
                              </button>
                            );
                          })}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => onAspectRatioChange(cycleOption(PRO_ASPECT_RATIOS, aspectRatio))}
                  className="inline-flex h-[28px] items-center gap-1 whitespace-nowrap rounded-[8px] border border-[#2D2D32] bg-[#242428] px-2.5 font-mono text-[11px] font-semibold tabular-nums text-[#E4E4E7] hover:bg-[#2E2E33]"
                >
                  <RectangleHorizontal className="h-3.5 w-3.5 text-[#A1A1AA]" strokeWidth={1.75} />
                  <span>{aspectRatio}</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onImageResolutionChange(cycleOption(PRO_IMAGE_RESOLUTIONS, imageResolution))
                  }
                  className="inline-flex h-[28px] items-center gap-1 whitespace-nowrap rounded-[8px] border border-[#2D2D32] bg-[#242428] px-2.5 font-mono text-[11px] font-semibold text-[#E4E4E7] hover:bg-[#2E2E33]"
                >
                  <Gem className="h-3 w-3 text-[#A1A1AA]" strokeWidth={1.75} />
                  <span>{imageResolution}</span>
                </button>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenModal('elements', 'characters')}
                className={`flex h-[68px] w-[86px] flex-col items-center justify-center gap-1 rounded-[12px] p-1.5 text-center transition-colors ${
                  activeReferencesCount > 0
                    ? 'border border-white/80 bg-[#242428]'
                    : 'border border-dashed border-[#3A3A40] bg-[#212125] hover:border-white/60 hover:bg-[#26262B]'
                }`}
              >
                <UserPlus className="h-3.5 w-3.5 text-[#F4F4F5]" strokeWidth={1.75} />
                <span className="text-[9.5px] font-bold uppercase tracking-[0.05em] text-[#F4F4F5]">
                  + Character
                </span>
              </button>

              <button
                type="button"
                onClick={() => onOpenModal('camera')}
                className={`flex h-[68px] w-[86px] flex-col items-center justify-center gap-1 rounded-[12px] p-1.5 text-center transition-colors ${
                  camera.lens !== 'Auto' || camera.camera !== 'Auto'
                    ? 'border border-white/80 bg-[#242428]'
                    : 'border border-[#2D2D32] bg-[#212125] hover:border-[#3A3A40] hover:bg-[#26262B]'
                }`}
              >
                <CameraLensBadgeIcon />
                <span className="truncate text-[9px] font-medium text-[#A1A1AA]">
                  Lens: {camera.lens}
                </span>
              </button>

              <button
                type="button"
                onClick={onGenerate}
                disabled={isGenerating}
                className="flex h-[68px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-[14px] bg-[#E5FF00] px-6 text-[#09090B] shadow-[0_2px_0_0_#A3B800] transition-colors hover:bg-[#D7F000] active:translate-y-[1px] disabled:cursor-not-allowed disabled:opacity-60 md:min-w-[112px]"
              >
                <span className="text-[11px] font-extrabold uppercase tracking-[0.04em]">
                  {isGenerating ? 'BUSY...' : 'GENERATE'}
                </span>
                {!isGenerating && (
                  <span className="inline-flex items-center gap-1 font-mono text-[10.5px] font-bold tabular-nums text-[#09090B]/85">
                    <Sparkles className="h-2.5 w-2.5 fill-current" strokeWidth={1.75} />
                    ₹0
                  </span>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
