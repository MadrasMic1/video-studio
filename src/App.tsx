import {useCallback, useEffect, useRef, useState} from 'react';
import {ControlSidebar} from './components/ControlSidebar';
import {EditorWorkspace} from './components/editor/EditorWorkspace';
import {ExportWorkspace} from './components/export/ExportWorkspace';
import {HistoryDrawer} from './components/HistoryDrawer';
import {PreviewCanvas} from './components/PreviewCanvas';
import {ProStudioWorkspace} from './components/pro/ProStudioWorkspace';
import {Toast} from './components/Toast';
import {TopNav} from './components/TopNav';
import {
  CURATED_VISUALS,
  MODEL_OPTIONS,
  SAMPLE_TAG_PRESETS,
  VIDEO_QUALITY_OPTIONS,
  selectCuratedVisual,
} from './data/presets';
import {useHardwareModels} from './hooks/useHardwareModels';
import {
  AspectRatio,
  DurationSeconds,
  EditorClip,
  GenerationStatus,
  InputMode,
  IterationRecord,
  OutputFormat,
  QualityPreset,
  StudioTab,
  ToastMessage,
  UploadedAsset,
} from './types/studio';
import {
  downloadVisualFrame,
  exportWorkflowJson,
  loadEditorStateFromStorage,
  loadHistoryFromStorage,
  saveEditorStateToStorage,
  saveHistoryToStorage,
} from './utils/studioActions';

const SAMPLE_SET_BATCHES: string[][] = [
  ['35mm anamorphic', 'desaturated matte grade', 'slow dolly push'],
  ['directional side light', 'subtle analog film grain', 'deep obsidian shadows'],
  ['overcast atmospheric mist', 'architectural framing', '35mm anamorphic'],
];

export default function App() {
  // Pro Cinema Studio is the default active view for this build
  const [activeTab, setActiveTab] = useState<StudioTab>(StudioTab.Pro);

  // Hardware profiler & model compatibility registry (live backend with Tier 1 fallback)
  const {hardware, videoModels, imageModels, isBackendOnline} = useHardwareModels();

  // Basic Tab State
  const [mode, setMode] = useState<InputMode>(InputMode.Video);
  const [model, setModel] = useState<string>(MODEL_OPTIONS[0]);
  const [uploadedAsset, setUploadedAsset] = useState<UploadedAsset | null>(null);
  const [prompt, setPrompt] = useState<string>('');
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('16:9');
  const [duration, setDuration] = useState<DurationSeconds>(8);
  const [quality, setQuality] = useState<QualityPreset>('1080p');
  const [format, setFormat] = useState<OutputFormat>('MP4');

  const [activeVisualId, setActiveVisualId] = useState<string>(CURATED_VISUALS[0].id);
  const [isUpscaled, setIsUpscaled] = useState<boolean>(false);
  const [generationStatus, setGenerationStatus] = useState<GenerationStatus>('ready');
  const [progress, setProgress] = useState<number>(0);
  const [progressLabel, setProgressLabel] = useState<string>('Preparing frames');

  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [isMuted, setIsMuted] = useState<boolean>(false);

  const [history, setHistory] = useState<IterationRecord[]>(() => loadHistoryFromStorage());
  const initialEditor = useRef(loadEditorStateFromStorage());
  const [editorMediaBin, setEditorMediaBin] = useState<EditorClip[]>(
    initialEditor.current.mediaBin ?? [],
  );
  const [editorTimeline, setEditorTimeline] = useState<EditorClip[]>(
    initialEditor.current.timeline ?? [],
  );
  const [isHistoryOpen, setIsHistoryOpen] = useState<boolean>(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const sampleBatchIndexRef = useRef<number>(0);
  const jobTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const uploadedUrlRef = useRef<string | null>(null);
  const lastFrameRef = useRef<number | null>(null);

  const activeVisual =
    CURATED_VISUALS.find((item) => item.id === activeVisualId) ?? CURATED_VISUALS[0];

  const showToast = useCallback((title: string, description?: string) => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast({id: String(Date.now()), title, description});
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  useEffect(() => {
    saveHistoryToStorage(history);
  }, [history]);

  useEffect(() => {
    saveEditorStateToStorage({mediaBin: editorMediaBin, timeline: editorTimeline});
  }, [editorMediaBin, editorTimeline]);

  const handleVideoClipCreated = useCallback((clip: EditorClip) => {
    setEditorMediaBin((prev) => [clip, ...prev]);
    setEditorTimeline((prev) => [...prev, {...clip, id: `tl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`}]);
  }, []);

  useEffect(() => {
    return () => {
      if (jobTimerRef.current) window.clearInterval(jobTimerRef.current);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (uploadedUrlRef.current) URL.revokeObjectURL(uploadedUrlRef.current);
    };
  }, []);

  useEffect(() => {
    setCurrentTime((prev) => (prev > duration ? 0 : prev));
  }, [duration]);

  const basicRegistryModels = mode === InputMode.Video ? videoModels : imageModels;

  useEffect(() => {
    if (basicRegistryModels.length === 0) return;
    const valid = basicRegistryModels.some((m) => m.name === model && m.compatible);
    if (!valid) {
      const preferred =
        basicRegistryModels.find((m) => m.compatible && m.recommended) ??
        basicRegistryModels.find((m) => m.compatible);
      if (preferred) setModel(preferred.name);
    }
  }, [basicRegistryModels, model]);

  useEffect(() => {
    if (
      activeTab !== StudioTab.Basic ||
      !isPlaying ||
      generationStatus === 'generating' ||
      generationStatus === 'upscaling'
    ) {
      lastFrameRef.current = null;
      return;
    }

    let rafId = 0;
    const step = (timestamp: number) => {
      if (lastFrameRef.current === null) lastFrameRef.current = timestamp;
      const deltaSec = (timestamp - lastFrameRef.current) / 1000;
      lastFrameRef.current = timestamp;

      setCurrentTime((prev) => {
        const next = prev + deltaSec;
        return next >= duration ? 0 : next;
      });
      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [activeTab, isPlaying, duration, generationStatus]);

  const handleAssetSelect = useCallback(
    (file: File) => {
      if (uploadedUrlRef.current) URL.revokeObjectURL(uploadedUrlRef.current);
      const isAudio =
        file.type.startsWith('audio/') ||
        ['mp3', 'wav'].includes(file.name.split('.').pop()?.toLowerCase() ?? '');
      const previewUrl = URL.createObjectURL(file);
      uploadedUrlRef.current = previewUrl;
      setUploadedAsset({
        name: file.name,
        size: file.size,
        mimeType: file.type,
        kind: isAudio ? 'audio' : 'image',
        previewUrl,
      });
      showToast('Asset loaded', file.name);
    },
    [showToast],
  );

  const handleAssetRemove = useCallback(() => {
    if (uploadedUrlRef.current) {
      URL.revokeObjectURL(uploadedUrlRef.current);
      uploadedUrlRef.current = null;
    }
    setUploadedAsset(null);
  }, []);

  const handleAppendTag = useCallback((tag: string) => {
    setPrompt((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return tag;
      if (trimmed.toLowerCase().includes(tag.toLowerCase())) return prev;
      return `${trimmed}, ${tag}`;
    });
  }, []);

  const handleAppendSampleSet = useCallback(() => {
    const batch = SAMPLE_SET_BATCHES[sampleBatchIndexRef.current % SAMPLE_SET_BATCHES.length];
    sampleBatchIndexRef.current += 1;
    setPrompt((prev) => {
      const existing = prev.trim();
      const existingLower = existing.toLowerCase();
      const fresh = batch.filter((tag) => !existingLower.includes(tag.toLowerCase()));
      const additions =
        fresh.length > 0
          ? fresh
          : [SAMPLE_TAG_PRESETS[sampleBatchIndexRef.current % SAMPLE_TAG_PRESETS.length]];
      return existing ? `${existing}, ${additions.join(', ')}` : additions.join(', ');
    });
    showToast('Sample tags added', 'Style keywords appended to prompt.');
  }, [showToast]);

  const handleModeChange = useCallback((nextMode: InputMode) => {
    setMode(nextMode);
    if (nextMode === InputMode.Video) {
      setQuality((prev) => (VIDEO_QUALITY_OPTIONS.includes(prev) ? prev : '1080p'));
      setIsUpscaled(false);
    }
  }, []);

  const handleQualityChange = useCallback((nextQuality: QualityPreset) => {
    setQuality(nextQuality);
    setIsUpscaled(nextQuality === '4K');
  }, []);

  const handleGenerate = useCallback(() => {
    if (jobTimerRef.current) window.clearInterval(jobTimerRef.current);
    setIsPlaying(false);
    setCurrentTime(0);
    setGenerationStatus('generating');
    setProgress(8);
    setProgressLabel('Preparing frames');

    const startTime = Date.now();
    const totalMs = 1900;

    jobTimerRef.current = window.setInterval(() => {
      const elapsed = Date.now() - startTime;
      const pct = Math.min(100, Math.round((elapsed / totalMs) * 100));
      setProgress(pct);
      if (pct < 38) setProgressLabel('Preparing frames');
      else if (pct < 78) {
        setProgressLabel(mode === InputMode.Video ? 'Synthesizing motion' : 'Rendering detail pass');
      } else setProgressLabel('Finalizing output');

      if (pct >= 100) {
        if (jobTimerRef.current) {
          window.clearInterval(jobTimerRef.current);
          jobTimerRef.current = null;
        }
        const chosen = selectCuratedVisual(prompt, aspectRatio, activeVisualId, true);
        setActiveVisualId(chosen.id);
        setIsUpscaled(quality === '4K');
        setGenerationStatus('ready');
        setCurrentTime(0);

        const newRecord: IterationRecord = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          createdAt: new Date().toISOString(),
          prompt,
          mode,
          model,
          aspectRatio,
          duration,
          quality,
          format,
          visualId: chosen.id,
          isUpscaled: quality === '4K',
        };
        setHistory((prev) => [newRecord, ...prev].slice(0, 24));

        if (mode === InputMode.Video) {
          handleVideoClipCreated({
            id: `basic-${newRecord.id}`,
            source: 'basic',
            title: chosen.title,
            src: chosen.src,
            aspectRatio: aspectRatio === 'auto' ? chosen.naturalRatio : aspectRatio,
            baseDuration: duration,
            trimStart: 0,
            trimEnd: duration,
            speed: 1,
            volume: 80,
            brightness: 100,
            contrast: 100,
            saturation: 100,
            filter: 'normal',
            overlayText: '',
            overlayPosition: 'bottom',
            overlaySize: 22,
            transition: 'fade',
            createdAt: newRecord.createdAt,
          });
        }

        showToast(
          mode === InputMode.Video ? 'Video preview ready' : 'Image preview ready',
          mode === InputMode.Video
            ? `${chosen.title} · Added to Editor timeline.`
            : `${chosen.title} · ${aspectRatio === 'auto' ? chosen.naturalRatio : aspectRatio}`,
        );
      }
    }, 60);
  }, [activeVisualId, aspectRatio, duration, format, handleVideoClipCreated, mode, model, prompt, quality, showToast]);

  const handleUpscale = useCallback(() => {
    if (generationStatus === 'generating' || generationStatus === 'upscaling') return;
    if (jobTimerRef.current) window.clearInterval(jobTimerRef.current);
    setIsPlaying(false);
    setGenerationStatus('upscaling');
    setProgress(10);
    setProgressLabel('Analyzing frame detail');

    const targetQuality: QualityPreset = mode === InputMode.Video ? '1080p' : '4K';
    const startTime = Date.now();
    const totalMs = 1400;

    jobTimerRef.current = window.setInterval(() => {
      const elapsed = Date.now() - startTime;
      const pct = Math.min(100, Math.round((elapsed / totalMs) * 100));
      setProgress(pct);
      setProgressLabel(
        pct < 60
          ? `Upscaling resolution to ${targetQuality}`
          : 'Applying final sharpening',
      );

      if (pct >= 100) {
        if (jobTimerRef.current) {
          window.clearInterval(jobTimerRef.current);
          jobTimerRef.current = null;
        }
        setQuality(targetQuality);
        setIsUpscaled(true);
        setGenerationStatus('ready');
        setHistory((prev) =>
          prev.length > 0 && prev[0].visualId === activeVisualId
            ? [{...prev[0], quality: targetQuality, isUpscaled: true}, ...prev.slice(1)]
            : prev,
        );
        showToast(
          `Upscaled to ${targetQuality}`,
          `Preview output upgraded to ${targetQuality}.`,
        );
      }
    }, 60);
  }, [activeVisualId, generationStatus, mode, showToast]);

  const handleDownload = useCallback(async () => {
    const customImageUrl = uploadedAsset?.kind === 'image' ? uploadedAsset.previewUrl : null;
    const result = await downloadVisualFrame(activeVisual, customImageUrl, format, isUpscaled);
    showToast(
      `Downloaded ${result.filename}`,
      result.usedStillFallback ? `Saved high-resolution frame (${format} mode).` : undefined,
    );
  }, [activeVisual, format, isUpscaled, showToast, uploadedAsset]);

  const handleExport = useCallback(() => {
    const filename = exportWorkflowJson(
      {
        application: 'AI Video Studio',
        exportedAt: new Date().toISOString(),
        mode,
        model,
        prompt,
        aspectRatio,
        durationSeconds: duration,
        quality: isUpscaled ? '4K' : quality,
        format,
        visual: {id: activeVisual.id, title: activeVisual.title},
      },
      activeVisual.id,
    );
    showToast('Workflow exported', filename);
  }, [activeVisual, aspectRatio, duration, format, isUpscaled, mode, model, prompt, quality, showToast]);

  const handleRestoreIteration = useCallback(
    (record: IterationRecord) => {
      setMode(record.mode);
      setModel(record.model);
      setPrompt(record.prompt);
      setAspectRatio(record.aspectRatio);
      if (record.duration) setDuration(record.duration);
      setQuality(record.quality);
      setFormat(record.format);
      setActiveVisualId(record.visualId);
      setIsUpscaled(record.isUpscaled);
      setCurrentTime(0);
      setIsPlaying(false);
      setIsHistoryOpen(false);
      showToast('Iteration restored');
    },
    [showToast],
  );

  const previewCustomImage = uploadedAsset?.kind === 'image' ? uploadedAsset.previewUrl : null;

  return (
    <div className="flex min-h-screen flex-col bg-[#09090B] text-[#F4F4F5] lg:h-screen lg:overflow-hidden">
      <TopNav
        activeTab={activeTab}
        onTabChange={setActiveTab}
        editorClipCount={editorTimeline.length}
        hardwareTitle={`${hardware.gpu_name} · ${hardware.vram_total_gb} GB VRAM · ${hardware.ram_total_gb} GB RAM · Tier ${hardware.tier}${isBackendOnline ? ' (Local backend connected)' : ' (Reference profile · backend offline)'}`}
      />

      {activeTab === StudioTab.Pro ? (
        <ProStudioWorkspace
          onNotify={showToast}
          onVideoGenerated={handleVideoClipCreated}
          videoRegistryModels={videoModels}
          imageRegistryModels={imageModels}
        />
      ) : activeTab === StudioTab.Editor ? (
        <EditorWorkspace
          mediaBin={editorMediaBin}
          timeline={editorTimeline}
          onTimelineChange={setEditorTimeline}
          onAddMediaClip={(clip) => setEditorMediaBin((prev) => [clip, ...prev])}
          onSendToExport={() => setActiveTab(StudioTab.Export)}
          onNotify={showToast}
        />
      ) : activeTab === StudioTab.Export ? (
        <ExportWorkspace timeline={editorTimeline} onNotify={showToast} />
      ) : (
        <main className="flex min-h-0 flex-1 flex-col lg:flex-row">
          <ControlSidebar
            mode={mode}
            onModeChange={handleModeChange}
            model={model}
            onModelChange={setModel}
            uploadedAsset={uploadedAsset}
            onAssetSelect={handleAssetSelect}
            onAssetRemove={handleAssetRemove}
            prompt={prompt}
            onPromptChange={setPrompt}
            onAppendTag={handleAppendTag}
            onAppendSampleSet={handleAppendSampleSet}
            aspectRatio={aspectRatio}
            onAspectRatioChange={setAspectRatio}
            duration={duration}
            onDurationChange={setDuration}
            quality={quality}
            onQualityChange={handleQualityChange}
            format={format}
            onFormatChange={setFormat}
            generationStatus={generationStatus}
            onGenerate={handleGenerate}
            registryModels={basicRegistryModels}
          />
          <PreviewCanvas
            visual={activeVisual}
            customImageUrl={previewCustomImage}
            aspectRatio={aspectRatio}
            duration={duration}
            quality={quality}
            format={format}
            isUpscaled={isUpscaled}
            generationStatus={generationStatus}
            progress={progress}
            progressLabel={progressLabel}
            isPlaying={isPlaying}
            currentTime={currentTime}
            isMuted={isMuted}
            historyCount={history.length}
            onTogglePlay={() => setIsPlaying((prev) => !prev)}
            onSeek={(time) => setCurrentTime(time)}
            onToggleMute={() => setIsMuted((prev) => !prev)}
            onDownload={handleDownload}
            onExport={handleExport}
            onUpscale={handleUpscale}
            onOpenHistory={() => setIsHistoryOpen(true)}
          />
        </main>
      )}

      <HistoryDrawer
        isOpen={isHistoryOpen}
        items={history}
        onClose={() => setIsHistoryOpen(false)}
        onRestore={handleRestoreIteration}
        onDelete={(id) => setHistory((prev) => prev.filter((item) => item.id !== id))}
        onClearAll={() => {
          setHistory([]);
          showToast('History cleared');
        }}
      />

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
