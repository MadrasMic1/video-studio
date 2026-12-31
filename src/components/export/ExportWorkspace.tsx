import {
  Bookmark,
  Check,
  ChevronDown,
  Download,
  Eye,
  EyeOff,
  Film,
  FolderOpen,
  Heart,
  MessageCircle,
  MoreHorizontal,
  Music2,
  Pause,
  Play,
  Repeat2,
  Send,
  Share2,
  ThumbsDown,
  ThumbsUp,
  User,
} from 'lucide-react';
import {useEffect, useMemo, useRef, useState} from 'react';
import {
  EditorClip,
  ExportAspectRatio,
  ExportFormat,
  ExportPlatform,
} from '../../types/studio';
import {
  downloadUrlAsFile,
  exportWorkflowJson,
  formatTimecode,
} from '../../utils/studioActions';
import {
  buildClipCssFilter,
  getClipEffectiveDuration,
} from '../editor/EditorWorkspace';

interface ExportWorkspaceProps {
  timeline: EditorClip[];
  onNotify: (title: string, description?: string) => void;
}

const PLATFORMS: {id: ExportPlatform; label: string; defaultRatio: ExportAspectRatio; defaultBitrate: number}[] = [
  {id: 'custom', label: 'Custom Export', defaultRatio: '16:9', defaultBitrate: 16},
  {id: 'youtube', label: 'YouTube', defaultRatio: '16:9', defaultBitrate: 24},
  {id: 'instagram', label: 'Instagram', defaultRatio: '9:16', defaultBitrate: 12},
  {id: 'tiktok', label: 'TikTok', defaultRatio: '9:16', defaultBitrate: 10},
];

const ASPECT_RATIOS: {id: ExportAspectRatio; label: string; css: string; isVertical: boolean}[] = [
  {id: '16:9', label: '16:9', css: '16 / 9', isVertical: false},
  {id: '9:16', label: '9:16', css: '9 / 16', isVertical: true},
  {id: '4:5', label: '4:5', css: '4 / 5', isVertical: true},
  {id: '1:1', label: '1:1', css: '1 / 1', isVertical: false},
  {id: '21:9', label: '21:9', css: '21 / 9', isVertical: false},
];

const EXPORT_FORMATS: ExportFormat[] = [
  'MP4 (H.264)',
  'MP4 (H.265)',
  'WEBM (VP9)',
  'MOV (ProRes)',
];

const BITRATE_PRESETS = [4, 8, 12, 16, 24, 35, 50];
const VIDEO_EXPORT_RESOLUTIONS = ['480p', '720p', '1080p'] as const;

const QUICK_LOCATIONS = [
  'Downloads / Video Studio',
  'Downloads',
  'Desktop',
  'Documents',
  'Videos',
  'Movies',
];

export function ExportWorkspace({timeline, onNotify}: ExportWorkspaceProps) {
  const [platform, setPlatform] = useState<ExportPlatform>('instagram');
  const [aspectRatio, setAspectRatio] = useState<ExportAspectRatio>('9:16');
  const [format, setFormat] = useState<ExportFormat>('MP4 (H.264)');
  const [resolution, setResolution] = useState<(typeof VIDEO_EXPORT_RESOLUTIONS)[number]>('1080p');
  const [bitrateMbps, setBitrateMbps] = useState<number>(12);
  const [fileName, setFileName] = useState<string>('video-studio-export');
  const [exportLocation, setExportLocation] = useState<string>('Downloads / Video Studio');
  const [showLocationMenu, setShowLocationMenu] = useState<boolean>(false);
  const [showOverlay, setShowOverlay] = useState<boolean>(true);
  const [username, setUsername] = useState<string>('videostudio.ai');
  const [description, setDescription] = useState<string>(
    'Shot & graded inside Video Studio · check out the framing and safe zones before posting #cinema #aivideo',
  );
  const [isFollowing, setIsFollowing] = useState<boolean>(false);
  const [isLiked, setIsLiked] = useState<boolean>(false);
  const [isSaved, setIsSaved] = useState<boolean>(false);

  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playhead, setPlayhead] = useState<number>(0);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [exportProgress, setExportProgress] = useState<number>(0);
  const lastFrameRef = useRef<number | null>(null);
  const exportTimerRef = useRef<number | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const locationPickerRef = useRef<HTMLDivElement | null>(null);
  const directoryHandleRef = useRef<{
    name: string;
    getFileHandle?: (
      name: string,
      options?: {create?: boolean},
    ) => Promise<{
      createWritable: () => Promise<{
        write: (data: Blob | string) => Promise<void>;
        close: () => Promise<void>;
      }>;
    }>;
  } | null>(null);

  const segments = useMemo(() => {
    let cursor = 0;
    return timeline.map((clip) => {
      const dur = getClipEffectiveDuration(clip);
      const seg = {clip, start: cursor, end: cursor + dur, duration: dur};
      cursor += dur;
      return seg;
    });
  }, [timeline]);

  const totalDuration = useMemo(
    () => segments.reduce((sum, s) => sum + s.duration, 0),
    [segments],
  );

  const displayDuration = Math.max(totalDuration, 8);

  useEffect(() => {
    const input = folderInputRef.current;
    if (input) {
      input.setAttribute('webkitdirectory', '');
      input.setAttribute('directory', '');
    }
    return () => {
      if (exportTimerRef.current) window.clearInterval(exportTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!showLocationMenu) return;
    const handleOutside = (event: MouseEvent) => {
      if (
        locationPickerRef.current &&
        !locationPickerRef.current.contains(event.target as Node)
      ) {
        setShowLocationMenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [showLocationMenu]);

  useEffect(() => {
    if (!isPlaying || totalDuration <= 0) {
      lastFrameRef.current = null;
      return;
    }
    let rafId = 0;
    const step = (ts: number) => {
      if (lastFrameRef.current === null) lastFrameRef.current = ts;
      const delta = (ts - lastFrameRef.current) / 1000;
      lastFrameRef.current = ts;
      setPlayhead((prev) => (prev + delta >= totalDuration ? 0 : prev + delta));
      rafId = window.requestAnimationFrame(step);
    };
    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPlaying, totalDuration]);

  const activeClip = useMemo(() => {
    if (segments.length === 0) return null;
    const seg =
      segments.find((s) => playhead >= s.start && playhead < s.end) ??
      segments[segments.length - 1];
    return seg.clip;
  }, [segments, playhead]);

  const ratioMeta =
    ASPECT_RATIOS.find((r) => r.id === aspectRatio) ?? ASPECT_RATIOS[0];

  const estimatedSizeMb = ((displayDuration * bitrateMbps) / 8).toFixed(1);

  const handlePlatformChange = (next: ExportPlatform) => {
    setPlatform(next);
    const meta = PLATFORMS.find((p) => p.id === next);
    if (meta) {
      setAspectRatio(meta.defaultRatio);
      setBitrateMbps(meta.defaultBitrate);
    }
    setShowOverlay(next !== 'custom');
  };

  const handleChooseLocation = async () => {
    const isInIframe = (() => {
      try {
        return window.self !== window.top;
      } catch {
        return true;
      }
    })();

    const win = window as Window & {
      showDirectoryPicker?: (options?: {mode?: 'read' | 'readwrite'}) => Promise<{
        name: string;
        getFileHandle?: (
          name: string,
          options?: {create?: boolean},
        ) => Promise<{
          createWritable: () => Promise<{
            write: (data: Blob | string) => Promise<void>;
            close: () => Promise<void>;
          }>;
        }>;
      }>;
    };

    if (!isInIframe && typeof win.showDirectoryPicker === 'function') {
      try {
        const handle = await win.showDirectoryPicker({mode: 'readwrite'});
        if (handle?.name) {
          directoryHandleRef.current = handle;
          setExportLocation(handle.name);
          setShowLocationMenu(false);
          onNotify('Save location updated', `Exports will save to "${handle.name}".`);
        }
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        // Fall back to webkitdirectory input / quick menu when blocked
      }
    }

    if (folderInputRef.current) {
      folderInputRef.current.value = '';
      try {
        folderInputRef.current.click();
        return;
      } catch {
        // Fall through to in-app location menu
      }
    }

    setShowLocationMenu(true);
  };

  const handleFolderInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) {
      setShowLocationMenu(true);
      return;
    }
    const first = files[0] as File & {webkitRelativePath?: string};
    const relPath = first.webkitRelativePath ?? '';
    const folderName = relPath ? relPath.split('/')[0] : '';
    if (folderName) {
      directoryHandleRef.current = null;
      setExportLocation(folderName);
      setShowLocationMenu(false);
      onNotify('Save location updated', `Selected folder: "${folderName}".`);
    }
  };

  const handleExport = () => {
    if (isExporting) return;
    if (exportTimerRef.current) window.clearInterval(exportTimerRef.current);
    setIsExporting(true);
    setExportProgress(8);

    const start = Date.now();
    const totalMs = 1500;
    exportTimerRef.current = window.setInterval(() => {
      const pct = Math.min(100, Math.round(((Date.now() - start) / totalMs) * 100));
      setExportProgress(pct);
      if (pct >= 100) {
        if (exportTimerRef.current) {
          window.clearInterval(exportTimerRef.current);
          exportTimerRef.current = null;
        }
        setIsExporting(false);

        const cleanName =
          fileName.trim().replace(/[^a-zA-Z0-9._-]+/g, '-') ||
          `${platform}-${aspectRatio.replace(':', 'x')}-${resolution}`;
        const exportPayload = {
          application: 'Video Studio',
          exportedAt: new Date().toISOString(),
          fileName: cleanName,
          location: exportLocation.trim() || 'Downloads / Video Studio',
          platform,
          aspectRatio,
          format,
          resolution,
          bitrateMbps,
          estimatedSizeMb: Number(estimatedSizeMb),
          overlay: {username, description, visible: showOverlay},
          clipsCount: timeline.length,
          totalDurationSeconds: Number(totalDuration.toFixed(2)),
        };

        const dirHandle = directoryHandleRef.current;
        if (dirHandle?.getFileHandle) {
          void (async () => {
            try {
              const jsonFileName = `${cleanName}.json`;
              const jsonHandle = await dirHandle.getFileHandle!(jsonFileName, {create: true});
              const writable = await jsonHandle.createWritable();
              await writable.write(JSON.stringify(exportPayload, null, 2));
              await writable.close();
              if (activeClip) {
                const res = await fetch(activeClip.src);
                const blob = await res.blob();
                const mediaHandle = await dirHandle.getFileHandle!(`${cleanName}.jpg`, {
                  create: true,
                });
                const mediaWritable = await mediaHandle.createWritable();
                await mediaWritable.write(blob);
                await mediaWritable.close();
              }
              onNotify(
                'Export complete',
                `Saved ${cleanName} directly into "${dirHandle.name}".`,
              );
            } catch {
              const jsonName = exportWorkflowJson(exportPayload, cleanName);
              if (activeClip) void downloadUrlAsFile(activeClip.src, cleanName);
              onNotify(
                'Export complete',
                `Saved ${cleanName} to ${exportLocation.trim() || 'Downloads'} (${jsonName}).`,
              );
            }
          })();
          return;
        }

        const jsonName = exportWorkflowJson(exportPayload, cleanName);
        if (activeClip) {
          void downloadUrlAsFile(activeClip.src, cleanName);
        }
        onNotify(
          'Export complete',
          `Saved ${cleanName} to ${exportLocation.trim() || 'Downloads'} (${jsonName}).`,
        );
      }
    }, 60);
  };

  const handleTag = `@${username.replace(/^@+/, '').trim() || 'videostudio.ai'}`;
  const isVerticalPreview = ratioMeta.isVertical;
  const previewMaxWidth = isVerticalPreview
    ? 'max-w-[330px]'
    : aspectRatio === '1:1'
      ? 'max-w-[440px]'
      : 'max-w-[740px]';

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[#09090B]">
      {/* Top Platform Selector Bar */}
      <div className="flex shrink-0 flex-col border-b border-[#27272A] bg-[#121214] lg:flex-row lg:items-stretch">
        <div className="hidden items-center px-5 py-3 lg:flex lg:w-[360px] lg:shrink-0 lg:border-r lg:border-[#27272A]">
          <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#A1A1AA]">
            Export Settings
          </span>
        </div>

        <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-center gap-1.5">
            {PLATFORMS.map((p) => {
              const active = platform === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handlePlatformChange(p.id)}
                  aria-pressed={active}
                  className={`whitespace-nowrap rounded-full px-4 py-1.5 text-[12.5px] font-semibold transition-colors ${
                    active
                      ? 'bg-white text-[#09090B]'
                      : 'border border-[#27272A] bg-[#1A1A1D] text-[#A1A1AA] hover:border-[#3F3F46] hover:text-white'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setShowOverlay((prev) => !prev)}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#27272A] bg-[#1A1A1D] px-3.5 py-1.5 text-[12px] font-medium text-[#E4E4E7] transition-colors hover:border-white/50"
          >
            {showOverlay ? (
              <Eye className="h-3.5 w-3.5 text-[#DDF900]" strokeWidth={1.85} />
            ) : (
              <EyeOff className="h-3.5 w-3.5 text-[#71717A]" strokeWidth={1.85} />
            )}
            <span>{showOverlay ? 'Overlay On' : 'Overlay Off'}</span>
          </button>
        </div>
      </div>

      {/* Main Two-Column Export Studio */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
        {/* Left Export Settings Panel */}
        <aside className="studio-scrollbar shrink-0 space-y-5 overflow-y-auto border-b border-[#27272A] bg-[#121214] p-5 lg:w-[360px] lg:border-b-0 lg:border-r">
          {/* 1. Aspect Ratios */}
          <section className="space-y-2.5">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#71717A]">
              1. Aspect Ratios
            </h2>
            <div className="grid grid-cols-5 gap-1.5">
              {ASPECT_RATIOS.map((r) => {
                const active = aspectRatio === r.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setAspectRatio(r.id)}
                    aria-pressed={active}
                    className={`rounded-lg py-2 font-mono text-[11px] font-semibold transition-colors ${
                      active
                        ? 'bg-white text-[#09090B]'
                        : 'border border-[#27272A] bg-[#1A1A1D] text-[#A1A1AA] hover:border-[#3F3F46] hover:text-white'
                    }`}
                  >
                    {r.label}
                  </button>
                );
              })}
            </div>
          </section>

          {/* 2. Formats & Resolution */}
          <section className="space-y-2.5 border-t border-[#27272A] pt-4">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#71717A]">
              2. Format & Resolution
            </h2>
            <div className="grid grid-cols-2 gap-1.5">
              {EXPORT_FORMATS.map((fmt) => {
                const active = format === fmt;
                return (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => setFormat(fmt)}
                    className={`rounded-lg px-2.5 py-2 font-mono text-[11px] font-semibold transition-colors ${
                      active
                        ? 'bg-white text-[#09090B]'
                        : 'border border-[#27272A] bg-[#1A1A1D] text-[#A1A1AA] hover:border-[#3F3F46] hover:text-white'
                    }`}
                  >
                    {fmt}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-3 gap-1.5 pt-1">
              {VIDEO_EXPORT_RESOLUTIONS.map((res) => {
                const active = resolution === res;
                return (
                  <button
                    key={res}
                    type="button"
                    onClick={() => setResolution(res)}
                    className={`rounded-lg py-1.5 font-mono text-[11.5px] font-semibold transition-colors ${
                      active
                        ? 'border border-white bg-[#252529] text-white'
                        : 'border border-[#27272A] bg-[#1A1A1D] text-[#71717A] hover:text-white'
                    }`}
                  >
                    {res}
                  </button>
                );
              })}
            </div>
          </section>

          {/* 3. Bitrate */}
          <section className="space-y-2.5 border-t border-[#27272A] pt-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#71717A]">
                3. Bitrate
              </h2>
              <span className="font-mono text-[12px] font-bold tabular-nums text-[#DDF900]">
                {bitrateMbps} Mbps
              </span>
            </div>

            <input
              type="range"
              min={2}
              max={60}
              step={1}
              value={bitrateMbps}
              onChange={(e) => setBitrateMbps(Number(e.target.value))}
              className="w-full accent-[#DDF900]"
            />

            <div className="flex flex-wrap gap-1.5">
              {BITRATE_PRESETS.map((mbps) => (
                <button
                  key={mbps}
                  type="button"
                  onClick={() => setBitrateMbps(mbps)}
                  className={`rounded-full px-2.5 py-1 font-mono text-[10.5px] font-semibold transition-colors ${
                    bitrateMbps === mbps
                      ? 'bg-white text-[#09090B]'
                      : 'border border-[#27272A] bg-[#1A1A1D] text-[#A1A1AA] hover:text-white'
                  }`}
                >
                  {mbps}M
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between rounded-lg border border-[#27272A] bg-[#09090B] px-3 py-2 font-mono text-[11px]">
              <span className="text-[#71717A]">Est. file size</span>
              <span className="font-semibold tabular-nums text-white">
                ~{estimatedSizeMb} MB · {formatTimecode(displayDuration)}
              </span>
            </div>
          </section>

          {/* Platform Overlay Customization */}
          {platform !== 'custom' && (
            <section className="space-y-2.5 border-t border-[#27272A] pt-4">
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#71717A]">
                Social Preview Info
              </h2>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="@username"
                className="w-full rounded-lg border border-[#27272A] bg-[#1A1A1D] px-3 py-2 text-[12.5px] text-white placeholder-[#71717A] focus:border-white/50 focus:outline-none"
              />
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Video caption & hashtags..."
                className="w-full resize-none rounded-lg border border-[#27272A] bg-[#1A1A1D] px-3 py-2 text-[12px] leading-relaxed text-white placeholder-[#71717A] focus:border-white/50 focus:outline-none"
              />
            </section>
          )}

          {/* 4. Export: File Name, Location & Export CTA */}
          <section className="space-y-3 border-t border-[#27272A] pt-4">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#71717A]">
              4. Export
            </h2>

            <div className="space-y-2.5">
              <div className="space-y-1">
                <label
                  htmlFor="export-file-name"
                  className="block text-[11.5px] font-medium text-[#A1A1AA]"
                >
                  File Name :
                </label>
                <div className="flex items-center overflow-hidden rounded-lg border border-[#27272A] bg-[#1A1A1D] focus-within:border-white/50">
                  <input
                    id="export-file-name"
                    type="text"
                    value={fileName}
                    onChange={(e) => setFileName(e.target.value)}
                    placeholder="Enter file name..."
                    className="min-w-0 flex-1 bg-transparent px-3 py-2 font-mono text-[12px] text-white placeholder-[#71717A] focus:outline-none"
                  />
                  <span className="shrink-0 border-l border-[#27272A] bg-[#121214] px-2.5 py-2 font-mono text-[11px] text-[#71717A]">
                    {format.startsWith('WEBM')
                      ? '.webm'
                      : format.startsWith('MOV')
                        ? '.mov'
                        : '.mp4'}
                  </span>
                </div>
              </div>

              <div ref={locationPickerRef} className="relative space-y-1">
                <label
                  htmlFor="export-location"
                  className="block text-[11.5px] font-medium text-[#A1A1AA]"
                >
                  Location:
                </label>
                <div className="flex items-center gap-1.5">
                  <div className="flex min-w-0 flex-1 items-center overflow-hidden rounded-lg border border-[#27272A] bg-[#1A1A1D] focus-within:border-white/50">
                    <input
                      id="export-location"
                      type="text"
                      value={exportLocation}
                      onChange={(e) => {
                        directoryHandleRef.current = null;
                        setExportLocation(e.target.value);
                      }}
                      placeholder="Downloads / Video Studio"
                      className="min-w-0 flex-1 bg-transparent px-3 py-2 font-mono text-[12px] text-white placeholder-[#71717A] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowLocationMenu((prev) => !prev)}
                      title="Select save location"
                      aria-label="Select save location"
                      aria-expanded={showLocationMenu}
                      className="flex h-[34px] w-[28px] shrink-0 items-center justify-center text-[#71717A] transition-colors hover:text-white"
                    >
                      <ChevronDown className="h-3.5 w-3.5" strokeWidth={2} />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleChooseLocation()}
                    title="Browse folder location"
                    aria-label="Browse folder location"
                    className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-lg border border-[#27272A] bg-[#1A1A1D] text-[#A1A1AA] transition-colors hover:border-white/50 hover:text-white"
                  >
                    <FolderOpen className="h-3.5 w-3.5" strokeWidth={1.85} />
                  </button>
                  <input
                    ref={folderInputRef}
                    type="file"
                    onChange={handleFolderInputChange}
                    className="hidden"
                    aria-hidden="true"
                    tabIndex={-1}
                  />
                </div>

                {showLocationMenu && (
                  <div className="absolute inset-x-0 bottom-full z-30 mb-1.5 overflow-hidden rounded-xl border border-[#27272A] bg-[#18181B] py-1 shadow-2xl">
                    <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#71717A]">
                      Save Location
                    </div>
                    {QUICK_LOCATIONS.map((loc) => {
                      const active = exportLocation === loc;
                      return (
                        <button
                          key={loc}
                          type="button"
                          onClick={() => {
                            directoryHandleRef.current = null;
                            setExportLocation(loc);
                            setShowLocationMenu(false);
                          }}
                          className={`flex w-full items-center justify-between px-3 py-1.5 text-left font-mono text-[11.5px] transition-colors ${
                            active
                              ? 'bg-[#27272A] text-white'
                              : 'text-[#A1A1AA] hover:bg-[#222226] hover:text-white'
                          }`}
                        >
                          <span className="truncate">{loc}</span>
                          {active && <Check className="h-3.5 w-3.5 shrink-0 text-[#DDF900]" />}
                        </button>
                      );
                    })}
                    <div className="my-1 border-t border-[#27272A]" />
                    <button
                      type="button"
                      onClick={() => {
                        setShowLocationMenu(false);
                        void handleChooseLocation();
                      }}
                      className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[11.5px] font-medium text-[#DDF900] transition-colors hover:bg-[#222226]"
                    >
                      <FolderOpen className="h-3.5 w-3.5 shrink-0" strokeWidth={1.9} />
                      <span>Browse folder on device…</span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            {isExporting && (
              <div className="space-y-1.5">
                <div className="flex justify-between font-mono text-[11px]">
                  <span className="text-[#A1A1AA]">Rendering {platform}...</span>
                  <span className="font-bold text-[#DDF900]">{exportProgress}%</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#27272A]">
                  <div
                    className="h-full rounded-full bg-[#DDF900] transition-[width] duration-100"
                    style={{width: `${exportProgress}%`}}
                  />
                </div>
              </div>
            )}
            <button
              type="button"
              onClick={handleExport}
              disabled={isExporting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#DDF900] px-5 py-3 text-[13px] font-extrabold uppercase tracking-[0.06em] text-[#09090B] transition-colors hover:bg-[#CBE600] disabled:opacity-60"
            >
              <Download className="h-4 w-4" strokeWidth={2.2} />
              {isExporting ? 'EXPORTING...' : 'EXPORT'}
            </button>
          </section>
        </aside>

        {/* Right Live Preview Stage with Authentic Social Overlays */}
        <main className="studio-scrollbar flex min-w-0 flex-1 flex-col items-center justify-center overflow-y-auto p-5 sm:p-8">
          <div className={`w-full ${previewMaxWidth} space-y-3`}>
            {/* Preview Video Frame */}
            <div
              className="relative w-full overflow-hidden rounded-2xl border border-[#27272A] bg-[#141416] shadow-2xl"
              style={{aspectRatio: ratioMeta.css}}
            >
              {activeClip ? (
                <>
                  <img
                    src={activeClip.src}
                    alt={activeClip.title}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                    style={{filter: buildClipCssFilter(activeClip)}}
                  />
                  {/* Editor text overlay preserved */}
                  {activeClip.overlayText.trim() && (
                    <div
                      className={`pointer-events-none absolute inset-x-5 flex justify-center text-center ${
                        activeClip.overlayPosition === 'top'
                          ? 'top-14'
                          : activeClip.overlayPosition === 'center'
                            ? 'top-1/2 -translate-y-1/2'
                            : 'bottom-28'
                      }`}
                    >
                      <span
                        className="rounded-lg bg-black/55 px-3 py-1 font-bold text-white backdrop-blur-sm"
                        style={{fontSize: `${Math.min(26, activeClip.overlaySize)}px`}}
                      >
                        {activeClip.overlayText}
                      </span>
                    </div>
                  )}
                </>
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-[#141416] px-6 text-center">
                  <Film className="h-8 w-8 text-[#3F3F46]" strokeWidth={1.5} />
                  <p className="text-[13px] font-semibold text-[#A1A1AA]">
                    Preview Frame
                  </p>
                  <p className="text-[11.5px] text-[#71717A]">
                    Generate a clip in Basic or Pro to preview your real footage under the overlay.
                  </p>
                </div>
              )}

              {/* Play/Pause tap area */}
              {activeClip && (
                <button
                  type="button"
                  onClick={() => setIsPlaying((prev) => !prev)}
                  aria-label={isPlaying ? 'Pause preview' : 'Play preview'}
                  className="group absolute left-3 top-3 z-20 flex h-8 w-8 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm transition-colors hover:bg-black/80"
                >
                  {isPlaying ? (
                    <Pause className="h-3.5 w-3.5 fill-current" />
                  ) : (
                    <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />
                  )}
                </button>
              )}

              {/* ======= CUSTOM EXPORT SAFE-ZONE GUIDES ======= */}
              {platform === 'custom' && showOverlay && (
                <div className="pointer-events-none absolute inset-5 border border-dashed border-white/35">
                  <span className="absolute left-2 top-2 rounded bg-black/60 px-1.5 py-0.5 font-mono text-[9px] text-white/80">
                    SAFE AREA · {aspectRatio} · {resolution}
                  </span>
                </div>
              )}

              {/* ======= INSTAGRAM REELS OVERLAY ======= */}
              {platform === 'instagram' && showOverlay && (
                <>
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />
                  <div className="absolute right-3 top-3 rounded-full bg-black/45 px-2.5 py-1 text-[10px] font-bold tracking-wide text-white backdrop-blur-sm">
                    Reels
                  </div>

                  {/* Right Action Rail: Like, Comment, Repost, Share, Save */}
                  <div className="absolute bottom-14 right-3 z-20 flex flex-col items-center gap-4 text-white">
                    <button
                      type="button"
                      onClick={() => setIsLiked((prev) => !prev)}
                      className="flex flex-col items-center gap-0.5"
                    >
                      <Heart
                        className={`h-6 w-6 drop-shadow ${isLiked ? 'fill-[#FF3040] text-[#FF3040]' : ''}`}
                        strokeWidth={1.9}
                      />
                      <span className="text-[10px] font-semibold">24.8K</span>
                    </button>
                    <div className="flex flex-col items-center gap-0.5">
                      <MessageCircle className="h-6 w-6 drop-shadow" strokeWidth={1.9} />
                      <span className="text-[10px] font-semibold">1,402</span>
                    </div>
                    <div className="flex flex-col items-center gap-0.5">
                      <Repeat2 className="h-6 w-6 drop-shadow" strokeWidth={1.9} />
                      <span className="text-[10px] font-semibold">892</span>
                    </div>
                    <div className="flex flex-col items-center gap-0.5">
                      <Send className="h-5 w-5 drop-shadow" strokeWidth={1.9} />
                      <span className="text-[10px] font-semibold">4.1K</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsSaved((prev) => !prev)}
                      className="flex flex-col items-center gap-0.5"
                    >
                      <Bookmark
                        className={`h-5 w-5 drop-shadow ${isSaved ? 'fill-white' : ''}`}
                        strokeWidth={1.9}
                      />
                    </button>
                    <MoreHorizontal className="h-5 w-5 text-white/90" />
                  </div>

                  {/* Bottom-Left Profile + Follow + Description */}
                  <div className="absolute bottom-4 left-3.5 right-14 z-20 space-y-2 text-white">
                    <div className="flex items-center gap-2">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/80 bg-[#27272A]">
                        <User className="h-4 w-4 text-white" />
                      </span>
                      <span className="truncate text-[12.5px] font-bold">{handleTag}</span>
                      <button
                        type="button"
                        onClick={() => setIsFollowing((prev) => !prev)}
                        className={`rounded-md border px-2.5 py-0.5 text-[10.5px] font-bold transition-colors ${
                          isFollowing
                            ? 'border-white/50 bg-white/15 text-white'
                            : 'border-white bg-transparent text-white hover:bg-white hover:text-black'
                        }`}
                      >
                        {isFollowing ? 'Following' : 'Follow'}
                      </button>
                    </div>
                    <p className="line-clamp-2 text-[11.5px] leading-snug text-white/95 drop-shadow">
                      {description}
                    </p>
                    <div className="flex items-center gap-1.5 text-[10px] text-white/85">
                      <Music2 className="h-3 w-3 shrink-0" />
                      <span className="truncate">Original audio · {handleTag}</span>
                    </div>
                  </div>
                </>
              )}

              {/* ======= TIKTOK OVERLAY ======= */}
              {platform === 'tiktok' && showOverlay && (
                <>
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />
                  <div className="pointer-events-none absolute inset-x-0 top-3.5 flex justify-center gap-4 text-[12px] font-bold text-white drop-shadow">
                    <span className="opacity-65">Following</span>
                    <span className="border-b-2 border-white pb-0.5">For You</span>
                  </div>

                  {/* Right Rail */}
                  <div className="absolute bottom-5 right-2.5 z-20 flex flex-col items-center gap-3.5 text-white">
                    <div className="relative mb-1">
                      <span className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-white bg-[#27272A]">
                        <User className="h-5 w-5" />
                      </span>
                      <button
                        type="button"
                        onClick={() => setIsFollowing((prev) => !prev)}
                        className="absolute -bottom-1.5 left-1/2 flex h-4 w-4 -translate-x-1/2 items-center justify-center rounded-full bg-[#FE2C55] text-[10px] font-bold text-white"
                        aria-label="Follow user"
                      >
                        {isFollowing ? '✓' : '+'}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsLiked((prev) => !prev)}
                      className="flex flex-col items-center gap-0.5"
                    >
                      <Heart
                        className={`h-6 w-6 drop-shadow ${isLiked ? 'fill-[#FE2C55] text-[#FE2C55]' : 'fill-white/95'}`}
                      />
                      <span className="text-[10px] font-bold">148.2K</span>
                    </button>
                    <div className="flex flex-col items-center gap-0.5">
                      <MessageCircle className="h-6 w-6 fill-white/95 drop-shadow" />
                      <span className="text-[10px] font-bold">3,841</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsSaved((prev) => !prev)}
                      className="flex flex-col items-center gap-0.5"
                    >
                      <Bookmark
                        className={`h-6 w-6 drop-shadow ${isSaved ? 'fill-[#FACE15] text-[#FACE15]' : 'fill-white/95'}`}
                      />
                      <span className="text-[10px] font-bold">19.4K</span>
                    </button>
                    <div className="flex flex-col items-center gap-0.5">
                      <Repeat2 className="h-6 w-6 drop-shadow" />
                      <span className="text-[10px] font-bold">6,210</span>
                    </div>
                    <div className="flex flex-col items-center gap-0.5">
                      <Share2 className="h-5 w-5 drop-shadow" />
                      <span className="text-[10px] font-bold">12.7K</span>
                    </div>
                  </div>

                  {/* Bottom-Left Username & Description */}
                  <div className="absolute bottom-4 left-3.5 right-14 z-20 space-y-1.5 text-white">
                    <p className="text-[13px] font-bold drop-shadow">{handleTag}</p>
                    <p className="line-clamp-2 text-[11.5px] leading-snug text-white/95 drop-shadow">
                      {description}
                    </p>
                    <div className="flex items-center gap-1.5 pt-0.5 text-[10.5px] text-white/90">
                      <Music2 className="h-3 w-3 shrink-0" />
                      <span className="truncate">Original Sound - {handleTag}</span>
                    </div>
                  </div>
                </>
              )}

              {/* ======= YOUTUBE SHORTS OVERLAY (vertical ratios) ======= */}
              {platform === 'youtube' && showOverlay && isVerticalPreview && (
                <>
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />
                  <div className="absolute right-3 top-3 rounded bg-[#FF0000] px-2 py-0.5 text-[10px] font-extrabold text-white">
                    Shorts
                  </div>

                  <div className="absolute bottom-6 right-3 z-20 flex flex-col items-center gap-3.5 text-white">
                    <button
                      type="button"
                      onClick={() => setIsLiked((prev) => !prev)}
                      className="flex flex-col items-center gap-0.5"
                    >
                      <ThumbsUp className={`h-5 w-5 ${isLiked ? 'fill-white' : ''}`} />
                      <span className="text-[10px] font-semibold">42K</span>
                    </button>
                    <div className="flex flex-col items-center gap-0.5">
                      <ThumbsDown className="h-5 w-5" />
                      <span className="text-[10px] font-semibold">Dislike</span>
                    </div>
                    <div className="flex flex-col items-center gap-0.5">
                      <MessageCircle className="h-5 w-5" />
                      <span className="text-[10px] font-semibold">918</span>
                    </div>
                    <div className="flex flex-col items-center gap-0.5">
                      <Repeat2 className="h-5 w-5" />
                      <span className="text-[10px] font-semibold">Repost</span>
                    </div>
                    <div className="flex flex-col items-center gap-0.5">
                      <Share2 className="h-5 w-5" />
                      <span className="text-[10px] font-semibold">Share</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsSaved((prev) => !prev)}
                      className="flex flex-col items-center gap-0.5"
                    >
                      <Bookmark className={`h-5 w-5 ${isSaved ? 'fill-white' : ''}`} />
                      <span className="text-[10px] font-semibold">Save</span>
                    </button>
                  </div>

                  <div className="absolute bottom-4 left-3.5 right-14 z-20 space-y-2 text-white">
                    <div className="flex items-center gap-2">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#27272A]">
                        <User className="h-3.5 w-3.5" />
                      </span>
                      <span className="truncate text-[12px] font-bold">{handleTag}</span>
                      <button
                        type="button"
                        onClick={() => setIsFollowing((prev) => !prev)}
                        className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-bold text-[#09090B]"
                      >
                        {isFollowing ? 'Subscribed' : 'Subscribe'}
                      </button>
                    </div>
                    <p className="line-clamp-2 text-[11.5px] leading-snug text-white/95">
                      {description}
                    </p>
                  </div>
                </>
              )}

              {/* ======= YOUTUBE LANDSCAPE PLAYER BAR ======= */}
              {platform === 'youtube' && showOverlay && !isVerticalPreview && (
                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-4 pb-2.5 pt-8">
                  <div className="h-1 w-full rounded-full bg-white/30">
                    <div className="h-full w-[38%] rounded-full bg-[#FF0000]" />
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[10.5px] font-mono text-white">
                    <span>{formatTimecode(playhead)} / {formatTimecode(displayDuration)}</span>
                    <span>HD · {resolution}</span>
                  </div>
                </div>
              )}
            </div>

            {/* ======= YOUTUBE LANDSCAPE METADATA BELOW PLAYER ======= */}
            {platform === 'youtube' && showOverlay && !isVerticalPreview && (
              <div className="space-y-3 rounded-xl border border-[#27272A] bg-[#121214] p-4">
                <p className="line-clamp-2 text-[14px] font-bold text-white">
                  {description}
                </p>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#27272A] text-white">
                      <User className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="text-[13px] font-bold text-white">{handleTag}</p>
                      <p className="text-[10.5px] text-[#71717A]">128K subscribers</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsFollowing((prev) => !prev)}
                      className={`ml-2 rounded-full px-3.5 py-1.5 text-[11.5px] font-bold transition-colors ${
                        isFollowing
                          ? 'bg-[#27272A] text-white'
                          : 'bg-white text-[#09090B] hover:bg-[#E4E4E7]'
                      }`}
                    >
                      {isFollowing ? 'Subscribed' : 'Subscribe'}
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-[11.5px] font-semibold text-white">
                    <button
                      type="button"
                      onClick={() => setIsLiked((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#222226] px-3 py-1.5 hover:bg-[#2E2E33]"
                    >
                      <ThumbsUp className={`h-3.5 w-3.5 ${isLiked ? 'fill-[#DDF900] text-[#DDF900]' : ''}`} />
                      42K
                    </button>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#222226] px-3 py-1.5">
                      <MessageCircle className="h-3.5 w-3.5" />
                      918
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#222226] px-3 py-1.5">
                      <Repeat2 className="h-3.5 w-3.5" />
                      Repost
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#222226] px-3 py-1.5">
                      <Share2 className="h-3.5 w-3.5" />
                      Share
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsSaved((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#222226] px-3 py-1.5 hover:bg-[#2E2E33]"
                    >
                      <Bookmark className={`h-3.5 w-3.5 ${isSaved ? 'fill-white' : ''}`} />
                      Save
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
