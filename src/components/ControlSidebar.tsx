import {
  ChevronDown,
  FileAudio,
  Film,
  Image as ImageIcon,
  Plus,
  Tag,
  Upload,
  X,
} from 'lucide-react';
import {ChangeEvent, DragEvent, useRef, useState} from 'react';
import {
  ASPECT_RATIO_OPTIONS,
  DURATION_OPTIONS,
  FORMAT_OPTIONS,
  MODEL_OPTIONS,
  QUALITY_OPTIONS,
  SAMPLE_TAG_PRESETS,
  VIDEO_QUALITY_OPTIONS,
} from '../data/presets';
import {
  AspectRatio,
  DurationSeconds,
  GenerationStatus,
  InputMode,
  OutputFormat,
  QualityPreset,
  RegistryModel,
  UploadedAsset,
} from '../types/studio';
import {formatFileSize} from '../utils/studioActions';

interface ControlSidebarProps {
  mode: InputMode;
  onModeChange: (mode: InputMode) => void;
  model: string;
  onModelChange: (model: string) => void;
  uploadedAsset: UploadedAsset | null;
  onAssetSelect: (file: File) => void;
  onAssetRemove: () => void;
  prompt: string;
  onPromptChange: (prompt: string) => void;
  onAppendTag: (tag: string) => void;
  onAppendSampleSet: () => void;
  aspectRatio: AspectRatio;
  onAspectRatioChange: (ratio: AspectRatio) => void;
  duration: DurationSeconds;
  onDurationChange: (duration: DurationSeconds) => void;
  quality: QualityPreset;
  onQualityChange: (quality: QualityPreset) => void;
  format: OutputFormat;
  onFormatChange: (format: OutputFormat) => void;
  generationStatus: GenerationStatus;
  onGenerate: () => void;
  registryModels?: RegistryModel[];
}

const ACCEPTED_MIME = [
  'image/jpeg',
  'image/png',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
];

export function ControlSidebar({
  mode,
  onModeChange,
  model,
  onModelChange,
  uploadedAsset,
  onAssetSelect,
  onAssetRemove,
  prompt,
  onPromptChange,
  onAppendTag,
  onAppendSampleSet,
  aspectRatio,
  onAspectRatioChange,
  duration,
  onDurationChange,
  quality,
  onQualityChange,
  format,
  onFormatChange,
  generationStatus,
  onGenerate,
  registryModels,
}: ControlSidebarProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [showTagTray, setShowTagTray] = useState(false);

  const isBusy = generationStatus === 'generating' || generationStatus === 'upscaling';

  const validateAndAccept = (file: File | undefined) => {
    if (!file) return;
    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    const validExt = ['jpg', 'jpeg', 'png', 'mp3', 'wav'].includes(ext);
    if (!ACCEPTED_MIME.includes(file.type) && !validExt) {
      setUploadError('Unsupported file. Use JPG, PNG, MP3, or WAV.');
      return;
    }
    setUploadError(null);
    onAssetSelect(file);
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    validateAndAccept(e.dataTransfer.files?.[0]);
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    validateAndAccept(e.target.files?.[0]);
    e.target.value = '';
  };

  const handleSampleTagsClick = () => {
    setShowTagTray(true);
    onAppendSampleSet();
  };

  const statusSubtitle =
    generationStatus === 'generating'
      ? `${duration}s duration • Synthesizing`
      : generationStatus === 'upscaling'
        ? 'Upscaling frame • Enhancing to 4K'
        : mode === InputMode.Video
          ? `${duration}s duration • ${quality} ${format}`
          : `${quality} ${format} • Ready`;

  return (
    <aside className="flex w-full shrink-0 flex-col border-b border-[#27272A] bg-[#121214] lg:h-full lg:w-[360px] lg:border-b-0 lg:border-r">
      <div className="studio-scrollbar flex-1 space-y-6 overflow-y-auto px-5 py-5">
        {/* 1. INPUT */}
        <section aria-labelledby="section-input" className="space-y-3.5">
          <h2
            id="section-input"
            className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#71717A]"
          >
            Input
          </h2>

          <div
            role="group"
            aria-label="Input mode"
            className="grid grid-cols-2 gap-1 rounded-lg border border-[#27272A] bg-[#09090B] p-1"
          >
            <button
              type="button"
              onClick={() => onModeChange(InputMode.Image)}
              aria-pressed={mode === InputMode.Image}
              className={`flex items-center justify-center gap-2 whitespace-nowrap rounded-md px-3 py-1.5 text-[13px] font-semibold transition-colors duration-150 ${
                mode === InputMode.Image
                  ? 'bg-white text-[#09090B]'
                  : 'text-[#A1A1AA] hover:bg-[#1A1A1D] hover:text-[#F4F4F5]'
              }`}
            >
              <ImageIcon className="h-3.5 w-3.5" strokeWidth={1.85} />
              Image
            </button>
            <button
              type="button"
              onClick={() => onModeChange(InputMode.Video)}
              aria-pressed={mode === InputMode.Video}
              className={`flex items-center justify-center gap-2 whitespace-nowrap rounded-md px-3 py-1.5 text-[13px] font-semibold transition-colors duration-150 ${
                mode === InputMode.Video
                  ? 'bg-white text-[#09090B]'
                  : 'text-[#A1A1AA] hover:bg-[#1A1A1D] hover:text-[#F4F4F5]'
              }`}
            >
              <Film className="h-3.5 w-3.5" strokeWidth={1.85} />
              Video
            </button>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="model-select" className="block text-[12px] font-medium text-[#A1A1AA]">
              Model
            </label>
            <div className="relative">
              <select
                id="model-select"
                value={model}
                onChange={(e) => onModelChange(e.target.value)}
                title={
                  registryModels?.find((m) => m.name === model)?.disabled_reason ??
                  registryModels?.find((m) => m.name === model)?.notes ??
                  undefined
                }
                className="w-full appearance-none rounded-lg border border-[#27272A] bg-[#1A1A1D] py-2.5 pl-3 pr-9 text-[13px] font-medium text-[#F4F4F5] transition-colors hover:bg-[#222226] focus:border-[#52525B] focus:outline-none"
              >
                {registryModels && registryModels.length > 0
                  ? registryModels.map((m) => (
                      <option
                        key={m.id}
                        value={m.name}
                        disabled={!m.compatible}
                        title={m.disabled_reason ?? m.notes ?? undefined}
                        className={
                          m.compatible
                            ? 'bg-[#1A1A1D] text-[#F4F4F5]'
                            : 'bg-[#1A1A1D] text-[#52525B]'
                        }
                      >
                        {m.name}
                        {!m.compatible
                          ? ` (Unavailable · Needs ${m.min_vram_gb}GB VRAM)`
                          : m.recommended
                            ? ' · Recommended'
                            : ''}
                      </option>
                    ))
                  : MODEL_OPTIONS.map((option) => (
                      <option key={option} value={option} className="bg-[#1A1A1D] text-[#F4F4F5]">
                        {option}
                      </option>
                    ))}
              </select>
              <ChevronDown
                className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#71717A]"
                strokeWidth={1.75}
              />
            </div>
          </div>

          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".jpg,.jpeg,.png,.mp3,.wav,image/jpeg,image/png,audio/mpeg,audio/wav"
              className="hidden"
              onChange={handleFileChange}
            />

            {!uploadedAsset ? (
              <div
                role="button"
                tabIndex={0}
                onClick={() => fileInputRef.current?.click()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                className={`flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed px-4 py-5 text-center transition-colors duration-150 ${
                  isDragging
                    ? 'border-white bg-[#222226]'
                    : 'border-[#3F3F46] bg-[#1A1A1D] hover:border-[#52525B] hover:bg-[#222226]'
                }`}
              >
                <Upload className="mb-2 h-4 w-4 text-[#A1A1AA]" strokeWidth={1.75} />
                <p className="text-[13px] font-medium text-[#F4F4F5]">
                  Drag &amp; drop image &amp; audio here
                </p>
                <p className="mt-1 text-[11px] text-[#71717A]">
                  Click to browse · JPG, PNG, MP3, WAV
                </p>
              </div>
            ) : (
              <div className="flex items-center gap-3 rounded-lg border border-[#27272A] bg-[#1A1A1D] p-2.5">
                {uploadedAsset.kind === 'image' ? (
                  <img
                    src={uploadedAsset.previewUrl}
                    alt={uploadedAsset.name}
                    referrerPolicy="no-referrer"
                    className="h-12 w-12 shrink-0 rounded-md border border-[#27272A] object-cover"
                  />
                ) : (
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md border border-[#27272A] bg-[#121214] text-[#F4F4F5]">
                    <FileAudio className="h-5 w-5" strokeWidth={1.6} />
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-medium text-[#F4F4F5]">
                    {uploadedAsset.name}
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] tabular-nums text-[#71717A]">
                    {uploadedAsset.kind === 'image' ? 'Image' : 'Audio'} ·{' '}
                    {formatFileSize(uploadedAsset.size)}
                  </p>
                  {uploadedAsset.kind === 'audio' && (
                    <audio
                      src={uploadedAsset.previewUrl}
                      controls
                      className="mt-1.5 h-6 w-full max-w-[180px]"
                    />
                  )}
                </div>

                <button
                  type="button"
                  onClick={onAssetRemove}
                  aria-label="Remove uploaded file"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[#71717A] transition-colors hover:bg-[#222226] hover:text-[#F4F4F5]"
                >
                  <X className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </div>
            )}

            {uploadError && (
              <p className="mt-1.5 text-[12px] text-[#E4E4E7]" role="alert">
                {uploadError}
              </p>
            )}
          </div>
        </section>

        <div className="h-px bg-[#27272A]" />

        {/* 2. PROMPT */}
        <section aria-labelledby="section-prompt" className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2
              id="section-prompt"
              className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#71717A]"
            >
              Prompt
            </h2>
            <button
              type="button"
              onClick={handleSampleTagsClick}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-[#27272A] bg-transparent px-2.5 py-1 text-[11px] font-medium text-[#A1A1AA] transition-colors hover:border-[#3F3F46] hover:bg-[#1A1A1D] hover:text-[#F4F4F5]"
            >
              <Tag className="h-3 w-3" strokeWidth={1.75} />
              Sample tags
            </button>
          </div>

          <textarea
            id="studio-prompt"
            value={prompt}
            onChange={(e) => onPromptChange(e.target.value)}
            rows={4}
            placeholder="Describe what you want..."
            aria-label="Generation prompt"
            className="w-full resize-none rounded-lg border border-[#27272A] bg-[#1A1A1D] px-3.5 py-3 text-[13px] leading-relaxed text-[#F4F4F5] placeholder-[#71717A] transition-colors hover:border-[#3F3F46] focus:border-[#52525B] focus:outline-none"
          />

          {showTagTray && (
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {SAMPLE_TAG_PRESETS.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => onAppendTag(tag)}
                  className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-[#27272A] bg-[#1A1A1D] px-2 py-1 text-[11px] font-medium text-[#A1A1AA] transition-colors hover:border-[#52525B] hover:bg-[#222226] hover:text-[#F4F4F5]"
                >
                  <Plus className="h-2.5 w-2.5" strokeWidth={2} />
                  {tag}
                </button>
              ))}
            </div>
          )}
        </section>

        <div className="h-px bg-[#27272A]" />

        {/* 3. ASPECT RATIO & DURATION */}
        <section aria-labelledby="section-aspect-duration" className="space-y-4">
          <h2
            id="section-aspect-duration"
            className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#71717A]"
          >
            Aspect Ratio &amp; Duration
          </h2>

          <div className="grid grid-cols-5 gap-1.5">
            {ASPECT_RATIO_OPTIONS.map((option) => {
              const selected = aspectRatio === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => onAspectRatioChange(option.value)}
                  aria-pressed={selected}
                  className={`flex flex-col items-center justify-between gap-2 rounded-lg px-1 py-2.5 transition-colors duration-150 ${
                    selected
                      ? 'border-[1.5px] border-white bg-[#1A1A1D] text-white'
                      : 'border border-[#27272A] bg-[#1A1A1D] text-[#A1A1AA] hover:border-[#3F3F46] hover:bg-[#222226] hover:text-[#F4F4F5]'
                  }`}
                >
                  <span className="flex h-6 items-center justify-center">
                    <span
                      className={`block rounded-[2px] border transition-colors ${
                        selected ? 'border-white' : 'border-[#71717A]'
                      } ${option.value === 'auto' ? 'border-dashed' : ''}`}
                      style={{
                        width: `${option.frameWidth}px`,
                        height: `${option.frameHeight}px`,
                      }}
                    />
                  </span>
                  <span className="text-center leading-tight">
                    <span className="block font-mono text-[11px] font-medium tabular-nums">
                      {option.label}
                    </span>
                    <span
                      className={`mt-0.5 block text-[9px] ${
                        selected ? 'text-[#A1A1AA]' : 'text-[#71717A]'
                      }`}
                    >
                      {option.caption}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          <div className="space-y-1.5">
            <span className="block text-[12px] font-medium text-[#A1A1AA]">Duration</span>
            <div className="grid grid-cols-4 gap-1.5">
              {DURATION_OPTIONS.map((seconds) => {
                const selected = duration === seconds;
                return (
                  <button
                    key={seconds}
                    type="button"
                    onClick={() => onDurationChange(seconds)}
                    aria-pressed={selected}
                    className={`rounded-full py-1.5 font-mono text-[12px] font-medium tabular-nums transition-colors duration-150 ${
                      selected
                        ? 'bg-white text-[#09090B]'
                        : 'border border-[#27272A] bg-[#1A1A1D] text-[#A1A1AA] hover:border-[#3F3F46] hover:bg-[#222226] hover:text-[#F4F4F5]'
                    }`}
                  >
                    {seconds}s
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1.5">
              <label htmlFor="quality-select" className="block text-[12px] font-medium text-[#A1A1AA]">
                Quality
              </label>
              <div className="relative">
                <select
                  id="quality-select"
                  value={quality}
                  onChange={(e) => onQualityChange(e.target.value as QualityPreset)}
                  className="w-full appearance-none rounded-lg border border-[#27272A] bg-[#1A1A1D] py-2 pl-3 pr-8 font-mono text-[12px] font-medium text-[#F4F4F5] transition-colors hover:bg-[#222226] focus:border-[#52525B] focus:outline-none"
                >
                  {(mode === InputMode.Video ? VIDEO_QUALITY_OPTIONS : QUALITY_OPTIONS).map((q) => (
                    <option key={q} value={q} className="bg-[#1A1A1D]">
                      {q}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#71717A]"
                  strokeWidth={1.75}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="format-select" className="block text-[12px] font-medium text-[#A1A1AA]">
                Format
              </label>
              <div className="relative">
                <select
                  id="format-select"
                  value={format}
                  onChange={(e) => onFormatChange(e.target.value as OutputFormat)}
                  className="w-full appearance-none rounded-lg border border-[#27272A] bg-[#1A1A1D] py-2 pl-3 pr-8 font-mono text-[12px] font-medium text-[#F4F4F5] transition-colors hover:bg-[#222226] focus:border-[#52525B] focus:outline-none"
                >
                  {FORMAT_OPTIONS.map((fmt) => (
                    <option key={fmt} value={fmt} className="bg-[#1A1A1D]">
                      {fmt}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#71717A]"
                  strokeWidth={1.75}
                />
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* 4. GENERATE — High-contrast acid lime CTA */}
      <div className="shrink-0 border-t border-[#27272A] bg-[#121214] px-5 py-4">
        <button
          type="button"
          onClick={onGenerate}
          disabled={isBusy}
          className="flex w-full items-center justify-center rounded-lg bg-[#DDF900] px-4 py-3 text-[13px] font-bold uppercase tracking-[0.06em] text-[#09090B] transition-colors duration-150 hover:bg-[#CBE600] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DDF900] focus-visible:ring-offset-2 focus-visible:ring-offset-[#121214]"
        >
          {generationStatus === 'generating' ? 'GENERATING...' : 'GENERATE'}
        </button>
        <p className="mt-2 text-center text-[11px] font-medium text-[#71717A]">
          {statusSubtitle}
        </p>
      </div>
    </aside>
  );
}
