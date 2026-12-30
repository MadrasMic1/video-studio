import {
  ArrowUpRight,
  Download,
  FileJson,
  History,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {useEffect, useMemo, useRef, useState} from 'react';
import {ASPECT_RATIO_OPTIONS} from '../data/presets';
import {
  AspectRatio,
  CuratedVisual,
  DurationSeconds,
  GenerationStatus,
  OutputFormat,
  QualityPreset,
} from '../types/studio';
import {formatTimecode} from '../utils/studioActions';

interface PreviewCanvasProps {
  visual: CuratedVisual;
  customImageUrl: string | null;
  aspectRatio: AspectRatio;
  duration: DurationSeconds;
  quality: QualityPreset;
  format: OutputFormat;
  isUpscaled: boolean;
  generationStatus: GenerationStatus;
  progress: number;
  progressLabel: string;
  isPlaying: boolean;
  currentTime: number;
  isMuted: boolean;
  historyCount: number;
  onTogglePlay: () => void;
  onSeek: (time: number) => void;
  onToggleMute: () => void;
  onDownload: () => void;
  onExport: () => void;
  onUpscale: () => void;
  onOpenHistory: () => void;
}

function parseAspectRatioValue(ratio: AspectRatio, natural: Exclude<AspectRatio, 'auto'>): number {
  const key = ratio === 'auto' ? natural : ratio;
  const [w, h] = key.split(':').map(Number);
  return w && h ? w / h : 16 / 9;
}

export function PreviewCanvas({
  visual,
  customImageUrl,
  aspectRatio,
  duration,
  quality,
  format,
  isUpscaled,
  generationStatus,
  progress,
  progressLabel,
  isPlaying,
  currentTime,
  isMuted,
  historyCount,
  onTogglePlay,
  onSeek,
  onToggleMute,
  onDownload,
  onExport,
  onUpscale,
  onOpenHistory,
}: PreviewCanvasProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<HTMLDivElement>(null);
  const [stageBounds, setStageBounds] = useState({width: 960, height: 540});
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [imageLoadFailed, setImageLoadFailed] = useState(false);

  const activeImageSrc = customImageUrl ?? visual.src;
  const effectiveRatioLabel = aspectRatio === 'auto' ? visual.naturalRatio : aspectRatio;
  const aspectMeta = ASPECT_RATIO_OPTIONS.find((item) => item.value === aspectRatio);

  useEffect(() => {
    setImageLoadFailed(false);
  }, [activeImageSrc]);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setStageBounds({width: rect.width, height: rect.height});
      }
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const handleFsChange = () => setIsFullscreen(document.fullscreenElement === playerRef.current);
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  const frameSize = useMemo(() => {
    const targetRatio = parseAspectRatioValue(aspectRatio, visual.naturalRatio);
    const maxW = Math.max(240, stageBounds.width);
    const maxH = Math.max(220, stageBounds.height);
    let width = maxW;
    let height = width / targetRatio;
    if (height > maxH) {
      height = maxH;
      width = height * targetRatio;
    }
    return {width: Math.round(width), height: Math.round(height)};
  }, [aspectRatio, visual.naturalRatio, stageBounds.width, stageBounds.height]);

  const handleFullscreenToggle = async () => {
    try {
      if (document.fullscreenElement === playerRef.current) {
        await document.exitFullscreen();
      } else if (playerRef.current?.requestFullscreen) {
        await playerRef.current.requestFullscreen();
      }
    } catch {
      // ignore restricted fullscreen
    }
  };

  const progressRatio = duration > 0 ? Math.min(1, Math.max(0, currentTime / duration)) : 0;
  const mediaScale = 1 + progressRatio * 0.055;
  const mediaTranslateX = (progressRatio - 0.5) * -1.5;
  const isBusy = generationStatus === 'generating' || generationStatus === 'upscaling';
  const effectiveQuality = isUpscaled ? '4K' : quality;

  return (
    <section className="flex min-w-0 flex-1 flex-col bg-[#09090B] lg:h-full">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-[#27272A] px-5 py-3.5 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <h1 className="truncate whitespace-nowrap text-[14px] font-semibold tracking-[-0.01em] text-[#F4F4F5]">
            {generationStatus === 'generating'
              ? 'Preview • Generating'
              : generationStatus === 'upscaling'
                ? 'Preview • Upscaling to 4K'
                : isPlaying
                  ? 'Preview • Playing'
                  : 'Preview • Ready to Play'}
          </h1>
          <span className="hidden text-[12px] text-[#71717A] sm:inline">{visual.title}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onDownload}
            disabled={isBusy}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#27272A] bg-[#121214] px-3 py-1.5 text-[12px] font-medium text-[#F4F4F5] transition-colors hover:border-[#3F3F46] hover:bg-[#1A1A1D] disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5 text-[#A1A1AA]" strokeWidth={1.75} />
            Download {format}
          </button>

          <button
            type="button"
            onClick={onExport}
            disabled={isBusy}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#27272A] bg-[#121214] px-3 py-1.5 text-[12px] font-medium text-[#F4F4F5] transition-colors hover:border-[#3F3F46] hover:bg-[#1A1A1D] disabled:opacity-50"
          >
            <FileJson className="h-3.5 w-3.5 text-[#A1A1AA]" strokeWidth={1.75} />
            Export
          </button>

          <button
            type="button"
            onClick={onUpscale}
            disabled={isBusy || effectiveQuality === '4K'}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#27272A] bg-[#121214] px-3 py-1.5 text-[12px] font-medium text-[#F4F4F5] transition-colors hover:border-[#3F3F46] hover:bg-[#1A1A1D] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <ArrowUpRight className="h-3.5 w-3.5 text-[#A1A1AA]" strokeWidth={1.75} />
            {effectiveQuality === '4K' ? '4K Ready' : 'Upscale to 4K'}
          </button>

          <button
            type="button"
            onClick={onOpenHistory}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#27272A] bg-[#121214] px-3 py-1.5 text-[12px] font-medium text-[#F4F4F5] transition-colors hover:border-[#3F3F46] hover:bg-[#1A1A1D]"
          >
            <History className="h-3.5 w-3.5 text-[#A1A1AA]" strokeWidth={1.75} />
            <span>History</span>
            {historyCount > 0 && (
              <span className="font-mono text-[11px] tabular-nums text-[#71717A]">
                ({historyCount})
              </span>
            )}
          </button>
        </div>
      </div>

      <div className="flex min-h-[420px] flex-1 items-center justify-center p-5 sm:p-8 lg:min-h-0">
        <div ref={stageRef} className="flex h-full w-full items-center justify-center">
          <div
            ref={playerRef}
            className="group relative flex overflow-hidden rounded-xl border border-[#27272A] bg-[#0D0D0F] transition-[width,height] duration-200 ease-out"
            style={
              isFullscreen
                ? {width: '100vw', height: '100vh', borderRadius: 0, border: 'none'}
                : {width: `${frameSize.width}px`, height: `${frameSize.height}px`}
            }
          >
            {!imageLoadFailed ? (
              <img
                src={activeImageSrc}
                alt={visual.subtitle}
                referrerPolicy="no-referrer"
                onError={() => setImageLoadFailed(true)}
                className="h-full w-full select-none object-cover will-change-transform"
                style={{
                  transform: `scale(${mediaScale.toFixed(4)}) translateX(${mediaTranslateX.toFixed(3)}%)`,
                  filter: isBusy ? 'brightness(0.32)' : 'brightness(1)',
                  transition: isBusy ? 'filter 200ms ease' : 'none',
                }}
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center bg-[#0D0D0F] px-6 text-center">
                <p className="text-[14px] font-medium text-[#F4F4F5]">{visual.title}</p>
                <p className="mt-1 text-[12px] text-[#71717A]">{visual.subtitle}</p>
              </div>
            )}

            <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between bg-gradient-to-b from-black/65 via-black/25 to-transparent px-4 py-3">
              <div className="flex items-center gap-2 text-[11px] font-medium text-[#E4E4E7]">
                <span className="font-mono tabular-nums">{effectiveQuality}</span>
                <span className="text-white/40" aria-hidden="true">·</span>
                <span className="font-mono">{format}</span>
                <span className="text-white/40" aria-hidden="true">·</span>
                <span>{aspectMeta?.caption ?? 'Landscape'}</span>
              </div>
              <span className="font-mono text-[11px] font-medium tabular-nums text-[#E4E4E7]">
                {effectiveRatioLabel}
              </span>
            </div>

            {!isBusy && (
              <button
                type="button"
                onClick={onTogglePlay}
                aria-label={isPlaying ? 'Pause preview' : 'Play preview'}
                className={`absolute left-1/2 top-1/2 flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white text-[#09090B] transition-opacity duration-150 ${
                  isPlaying ? 'opacity-0 group-hover:opacity-100' : 'opacity-100 hover:opacity-90'
                }`}
              >
                {isPlaying ? (
                  <Pause className="h-5 w-5 fill-current" strokeWidth={1.75} />
                ) : (
                  <Play className="ml-0.5 h-5 w-5 fill-current" strokeWidth={1.75} />
                )}
              </button>
            )}

            {isBusy && (
              <div
                role="status"
                aria-live="polite"
                className="absolute inset-0 flex flex-col items-center justify-center bg-black/55 px-6"
              >
                <div className="w-full max-w-xs space-y-3">
                  <div className="flex items-baseline justify-between gap-4">
                    <span className="text-[13px] font-medium text-[#F4F4F5]">{progressLabel}</span>
                    <span className="font-mono text-[12px] tabular-nums text-[#A1A1AA]">
                      {Math.round(progress)}%
                    </span>
                  </div>
                  <div className="h-1 w-full overflow-hidden rounded-full bg-[#27272A]">
                    <div
                      className="h-full rounded-full bg-[#DDF900] transition-[width] duration-150 ease-out"
                      style={{width: `${Math.min(100, Math.max(0, progress))}%`}}
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-4 pb-3 pt-8">
              <div className="relative mb-2.5 flex items-center">
                <div className="h-1 w-full overflow-hidden rounded-full bg-white/20">
                  <div
                    className="h-full rounded-full bg-white"
                    style={{width: `${progressRatio * 100}%`}}
                  />
                </div>
                <input
                  type="range"
                  min={0}
                  max={duration}
                  step={0.05}
                  value={currentTime}
                  onChange={(e) => onSeek(Number(e.target.value))}
                  aria-label="Seek preview timeline"
                  disabled={isBusy}
                  className="absolute inset-0 h-4 w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
                />
              </div>

              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={onTogglePlay}
                    disabled={isBusy}
                    aria-label={isPlaying ? 'Pause' : 'Play'}
                    className="text-[#F4F4F5] transition-opacity hover:opacity-80 disabled:opacity-40"
                  >
                    {isPlaying ? (
                      <Pause className="h-4 w-4 fill-current" strokeWidth={1.75} />
                    ) : (
                      <Play className="h-4 w-4 fill-current" strokeWidth={1.75} />
                    )}
                  </button>
                  <span className="font-mono text-[11px] font-medium tabular-nums text-[#E4E4E7]">
                    {formatTimecode(currentTime)}{' '}
                    <span className="text-[#A1A1AA]">/ {formatTimecode(duration)}</span>
                  </span>
                </div>

                <div className="flex items-center gap-3">
                  <span className="rounded border border-white/20 bg-black/40 px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums text-[#E4E4E7]">
                    {effectiveRatioLabel}
                  </span>
                  <button
                    type="button"
                    onClick={onToggleMute}
                    aria-label={isMuted ? 'Unmute preview' : 'Mute preview'}
                    className="text-[#E4E4E7] transition-opacity hover:opacity-80"
                  >
                    {isMuted ? (
                      <VolumeX className="h-4 w-4" strokeWidth={1.75} />
                    ) : (
                      <Volume2 className="h-4 w-4" strokeWidth={1.75} />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleFullscreenToggle}
                    aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                    className="text-[#E4E4E7] transition-opacity hover:opacity-80"
                  >
                    {isFullscreen ? (
                      <Minimize2 className="h-4 w-4" strokeWidth={1.75} />
                    ) : (
                      <Maximize2 className="h-4 w-4" strokeWidth={1.75} />
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
