import {
  Check,
  Copy,
  Download,
  FolderPlus,
  Heart,
  Home,
  Layers,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {useEffect, useRef, useState} from 'react';
import {
  HERO_SHOWCASE_CARDS,
  INITIAL_COLOR_PALETTES,
  INITIAL_ELEMENTS,
  INITIAL_LIGHTING_PRESETS,
  PRO_IMAGE_MODELS,
  PRO_VIDEO_MODELS,
} from '../../data/cinemaPresets';
import {CURATED_VISUALS} from '../../data/presets';
import {
  CameraConfigState,
  ColorPalettePreset,
  EditorClip,
  ElementCategory,
  ElementSourceTab,
  FilmSetupState,
  InputMode,
  LightingPreset,
  ProGenerationResult,
  ProModalType,
  ProNavSection,
  RegistryModel,
  StudioElement,
  StudioProject,
} from '../../types/studio';
import {
  compileCinemaPrompt,
  downloadUrlAsFile,
  formatRelativeTimestamp,
  loadProDataFromStorage,
  saveProDataToStorage,
} from '../../utils/studioActions';
import {CameraModal} from './CameraModal';
import {ColorPaletteModal} from './ColorPaletteModal';
import {ElementsModal} from './ElementsModal';
import {FilmSetupModal} from './FilmSetupModal';
import {LightingModal} from './LightingModal';
import {ProComposerDock} from './ProComposerDock';

interface ProStudioWorkspaceProps {
  onNotify: (title: string, description?: string) => void;
  onVideoGenerated?: (clip: EditorClip) => void;
  videoRegistryModels?: RegistryModel[];
  imageRegistryModels?: RegistryModel[];
}

const DEFAULT_FILM_SETUP: FilmSetupState = {
  genre: 'General',
  era: 'Auto',
  tempo: 'Auto',
};

const DEFAULT_CAMERA: CameraConfigState = {
  camera: 'Auto',
  lens: 'Auto',
  aperture: 'Auto',
  movements: [],
};

export function ProStudioWorkspace({
  onNotify,
  onVideoGenerated,
  videoRegistryModels,
  imageRegistryModels,
}: ProStudioWorkspaceProps) {
  const [navSection, setNavSection] = useState<ProNavSection>('home');
  const [isRailCollapsed, setIsRailCollapsed] = useState(false);

  // Persisted Pro Studio data
  const initialStored = useRef(loadProDataFromStorage());
  const [elements, setElements] = useState<StudioElement[]>(
    initialStored.current.elements?.length ? initialStored.current.elements : INITIAL_ELEMENTS,
  );
  const [palettes, setPalettes] = useState<ColorPalettePreset[]>(() => {
    const customStored = (initialStored.current.palettes ?? []).filter((p) => p.isCustom);
    return [...customStored, ...INITIAL_COLOR_PALETTES];
  });
  const [lightingPresets, setLightingPresets] = useState<LightingPreset[]>(
    initialStored.current.lightingPresets?.length
      ? initialStored.current.lightingPresets
      : INITIAL_LIGHTING_PRESETS,
  );
  const [generations, setGenerations] = useState<ProGenerationResult[]>(
    initialStored.current.generations ?? [],
  );
  const [projects, setProjects] = useState<StudioProject[]>(
    initialStored.current.projects ?? [
      {id: 'proj-pilot', name: 'Pilot Teaser', createdAt: new Date().toISOString()},
    ],
  );
  const [activeProjectId, setActiveProjectId] = useState<string | null>(
    projects[0]?.id ?? null,
  );
  const [newProjectName, setNewProjectName] = useState('');
  const [showNewProjectInput, setShowNewProjectInput] = useState(false);

  // Composer State
  const [composerMode, setComposerMode] = useState<InputMode>(InputMode.Video);
  const [prompt, setPrompt] = useState('');
  const [videoModel, setVideoModel] = useState(PRO_VIDEO_MODELS[0]);
  const [imageModel, setImageModel] = useState(PRO_IMAGE_MODELS[0]);
  const [videoResolution, setVideoResolution] = useState('1080p');
  const [imageResolution, setImageResolution] = useState('2K');
  const [aspectRatio, setAspectRatio] = useState('16:9');
  const [duration, setDuration] = useState('5s');
  const [audioOn, setAudioOn] = useState(true);
  const [batchCount, setBatchCount] = useState(1);

  // Modal Config State
  const [activeElementIds, setActiveElementIds] = useState<string[]>([]);
  const [filmSetup, setFilmSetup] = useState<FilmSetupState>(DEFAULT_FILM_SETUP);
  const [camera, setCamera] = useState<CameraConfigState>(DEFAULT_CAMERA);
  const [selectedPaletteId, setSelectedPaletteId] = useState<string | null>(null);
  const [selectedLightingId, setSelectedLightingId] = useState<string>('auto');

  const [openModal, setOpenModal] = useState<ProModalType>(null);
  const [elementsModalCategory, setElementsModalCategory] = useState<ElementCategory>('all');
  const [elementsModalSourceTab, setElementsModalSourceTab] =
    useState<ElementSourceTab>('elements');

  // Generation progress state
  const [isGenerating, setIsGenerating] = useState(false);
  const [genProgress, setGenProgress] = useState(0);
  const [genStage, setGenStage] = useState('Compiling cinema prompt');
  const [latestResultId, setLatestResultId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);

  const selectedPalette = palettes.find((p) => p.id === selectedPaletteId) ?? null;
  const selectedLighting =
    lightingPresets.find((l) => l.id === selectedLightingId) ?? lightingPresets[0] ?? null;
  const activeElements = elements.filter((el) => activeElementIds.includes(el.id));
  const latestResult =
    generations.find((g) => g.id === latestResultId) ?? generations[0] ?? null;

  useEffect(() => {
    saveProDataToStorage({elements, palettes, lightingPresets, generations, projects});
  }, [elements, palettes, lightingPresets, generations, projects]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, []);

  useEffect(() => {
    if (videoRegistryModels && videoRegistryModels.length > 0) {
      const valid = videoRegistryModels.some((m) => m.name === videoModel && m.compatible);
      if (!valid) {
        const preferred =
          videoRegistryModels.find((m) => m.compatible && m.recommended) ??
          videoRegistryModels.find((m) => m.compatible);
        if (preferred) setVideoModel(preferred.name);
      }
    }
  }, [videoRegistryModels, videoModel]);

  useEffect(() => {
    if (imageRegistryModels && imageRegistryModels.length > 0) {
      const valid = imageRegistryModels.some((m) => m.name === imageModel && m.compatible);
      if (!valid) {
        const preferred =
          imageRegistryModels.find((m) => m.compatible && m.recommended) ??
          imageRegistryModels.find((m) => m.compatible);
        if (preferred) setImageModel(preferred.name);
      }
    }
  }, [imageRegistryModels, imageModel]);

  const handleOpenModal = (
    modal: Exclude<ProModalType, null>,
    initialCategory: ElementCategory = 'all',
    initialSourceTab: ElementSourceTab = 'elements',
  ) => {
    if (modal === 'elements') {
      setElementsModalCategory(initialCategory);
      setElementsModalSourceTab(initialSourceTab);
    }
    setOpenModal(modal);
  };

  const handleToggleElement = (element: StudioElement) => {
    const alreadyActive = activeElementIds.includes(element.id);
    if (alreadyActive) {
      setActiveElementIds((prev) => prev.filter((id) => id !== element.id));
      onNotify(`Removed @${element.tag}`, 'Reference detached from shot.');
      return;
    }

    if (activeElementIds.length >= 50) {
      onNotify('Reference limit reached', 'Maximum 50 references per shot.');
      return;
    }

    // Ensure uploaded element stays in list if coming from Generations
    if (!elements.some((el) => el.id === element.id)) {
      setElements((prev) => [element, ...prev]);
    }

    setActiveElementIds((prev) => [...prev, element.id]);
    setPrompt((prev) => {
      const token = `@${element.tag}`;
      if (prev.includes(token)) return prev;
      const trimmed = prev.trim();
      return trimmed ? `${trimmed} ${token}` : token;
    });
    onNotify(`Added @${element.tag}`, 'Element tag inserted into prompt.');
  };

  const handleCreateElement = (created: StudioElement) => {
    setElements((prev) => [created, ...prev]);
    onNotify(`Saved @${created.tag}`, 'Reusable element stored in My elements.');
  };

  const handleToggleLikeElement = (id: string) => {
    setElements((prev) =>
      prev.map((el) => (el.id === id ? {...el, isLiked: !el.isLiked} : el)),
    );
  };

  const handleAppendMovementTag = (moveLabel: string) => {
    const cleanTag = `#${moveLabel.replace(/\s+/g, '')}`;
    setCamera((prev) => {
      const exists = prev.movements.includes(moveLabel);
      const nextMoves = exists
        ? prev.movements.filter((m) => m !== moveLabel)
        : [...prev.movements, moveLabel];
      return {...prev, movements: nextMoves};
    });
    setPrompt((prev) => {
      if (prev.includes(cleanTag)) return prev;
      const trimmed = prev.trim();
      return trimmed ? `${trimmed} ${cleanTag}` : cleanTag;
    });
    onNotify(`Added ${cleanTag}`, 'Camera move appended to prompt.');
  };

  const handleUploadReferenceFile = (file: File) => {
    const url = URL.createObjectURL(file);
    const cleanName = file.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_]/g, '') || 'UploadRef';
    const uploaded: StudioElement = {
      id: `upload-${Date.now()}`,
      name: cleanName,
      tag: cleanName,
      category: composerMode === InputMode.Image ? 'characters' : 'locations',
      thumbnail: url,
      description: `Uploaded reference (${file.name})`,
      source: 'upload',
    };
    setElements((prev) => [uploaded, ...prev]);
    setActiveElementIds((prev) => [...prev, uploaded.id]);
    setPrompt((prev) => {
      const token = `@${cleanName}`;
      return prev.trim() ? `${prev.trim()} ${token}` : token;
    });
    onNotify(`Uploaded @${cleanName}`, 'Attached to References.');
  };

  const handleGenerate = () => {
    if (isGenerating) return;
    if (timerRef.current) window.clearInterval(timerRef.current);

    setNavSection('home');
    setIsGenerating(true);
    setGenProgress(10);
    setGenStage('Compiling cinema prompt');

    const start = Date.now();
    const totalMs = 1750;

    timerRef.current = window.setInterval(() => {
      const elapsed = Date.now() - start;
      const pct = Math.min(100, Math.round((elapsed / totalMs) * 100));
      setGenProgress(pct);

      if (pct < 40) {
        setGenStage('Compiling cinema prompt');
      } else if (pct < 78) {
        setGenStage(
          composerMode === InputMode.Video
            ? 'Synthesizing camera & lighting pass'
            : 'Rendering high-detail frame',
        );
      } else {
        setGenStage('Finalizing output');
      }

      if (pct >= 100) {
        if (timerRef.current) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }

        const compiledPrompt = compileCinemaPrompt({
          mode: composerMode,
          prompt,
          model: composerMode === InputMode.Video ? videoModel : imageModel,
          aspectRatio,
          resolution: composerMode === InputMode.Video ? videoResolution : imageResolution,
          duration: composerMode === InputMode.Video ? duration : undefined,
          audioOn: composerMode === InputMode.Video ? audioOn : undefined,
          filmSetup,
          camera,
          colorPalette: selectedPalette,
          lighting: selectedLighting,
          activeElements,
        });

        // Pick a matching curated still based on genre/lighting/prompt keywords
        const lower = compiledPrompt.toLowerCase();
        const match =
          CURATED_VISUALS.find((v) =>
            v.keywords.some((kw) => lower.includes(kw)),
          ) ?? CURATED_VISUALS[generations.length % CURATED_VISUALS.length];

        const cameraLabel = [
          camera.camera !== 'Auto' ? camera.camera : '',
          camera.lens !== 'Auto' ? camera.lens : '',
        ]
          .filter(Boolean)
          .join(' • ') || 'Auto';

        const result: ProGenerationResult = {
          id: `gen-${Date.now()}`,
          createdAt: new Date().toISOString(),
          mode: composerMode,
          model: composerMode === InputMode.Video ? videoModel : imageModel,
          rawPrompt: prompt.trim(),
          compiledPrompt,
          aspectRatio,
          resolution: composerMode === InputMode.Video ? videoResolution : imageResolution,
          duration: composerMode === InputMode.Video ? duration : undefined,
          audioOn: composerMode === InputMode.Video ? audioOn : undefined,
          batchCount,
          visualSrc: match.src,
          visualTitle: match.title,
          isFavorite: false,
          projectId: activeProjectId,
          summary: {
            references: activeElementIds.length,
            filmSetup:
              filmSetup.genre === 'General' && filmSetup.era === 'Auto' && filmSetup.tempo === 'Auto'
                ? 'Auto'
                : filmSetup.genre,
            camera: cameraLabel,
            colorPalette: selectedPalette ? selectedPalette.name : 'Auto',
            lighting:
              selectedLighting && selectedLighting.id !== 'auto'
                ? selectedLighting.name
                : 'Auto',
          },
        };

        setGenerations((prev) => [result, ...prev]);
        setLatestResultId(result.id);
        setIsGenerating(false);

        if (composerMode === InputMode.Video && onVideoGenerated) {
          const parsedDur = parseInt(duration, 10) || 5;
          onVideoGenerated({
            id: `pro-${result.id}`,
            source: 'pro',
            title: result.visualTitle,
            src: result.visualSrc,
            aspectRatio: result.aspectRatio,
            baseDuration: parsedDur,
            trimStart: 0,
            trimEnd: parsedDur,
            speed: 1,
            volume: audioOn ? 80 : 0,
            brightness: 100,
            contrast: 100,
            saturation: 100,
            filter: 'normal',
            overlayText: '',
            overlayPosition: 'bottom',
            overlaySize: 22,
            transition: 'fade',
            createdAt: result.createdAt,
          });
        }

        onNotify(
          composerMode === InputMode.Video ? 'Video generated' : 'Image generated',
          composerMode === InputMode.Video
            ? `${match.title} · Added to Editor timeline.`
            : `${match.title} · Compiled prompt ready below composer.`,
        );
      }
    }, 60);
  };

  const handleToggleFavoriteGen = (id: string) => {
    setGenerations((prev) =>
      prev.map((g) => (g.id === id ? {...g, isFavorite: !g.isFavorite} : g)),
    );
  };

  const handleCopyPrompt = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1500);
      onNotify('Copied compiled prompt');
    } catch {
      onNotify('Copy unavailable');
    }
  };

  const handleCreateProject = () => {
    const clean = newProjectName.trim();
    if (!clean) return;
    const project: StudioProject = {
      id: `proj-${Date.now()}`,
      name: clean,
      createdAt: new Date().toISOString(),
    };
    setProjects((prev) => [project, ...prev]);
    setActiveProjectId(project.id);
    setNewProjectName('');
    setShowNewProjectInput(false);
    setNavSection('projects');
    onNotify('Project created', clean);
  };

  const navItems: {id: ProNavSection; label: string; icon: typeof Home; count?: number}[] = [
    {id: 'home', label: 'Home', icon: Home},
    {id: 'generations', label: 'My generations', icon: Sparkles, count: generations.length},
    {id: 'elements', label: 'My elements', icon: Layers, count: elements.length},
    {
      id: 'favorites',
      label: 'My favorites',
      icon: Heart,
      count: generations.filter((g) => g.isFavorite).length,
    },
    {id: 'projects', label: 'Projects', icon: FolderPlus, count: projects.length},
  ];

  const displayedGenerations =
    navSection === 'favorites'
      ? generations.filter((g) => g.isFavorite)
      : navSection === 'projects' && activeProjectId
        ? generations.filter((g) => g.projectId === activeProjectId)
        : generations;

  return (
    <div className="flex min-h-0 flex-1 overflow-hidden bg-[#09090B]">
      {/* Collapsible Left Navigation Rail */}
      <aside
        className={`hidden shrink-0 flex-col border-r border-[#27272A] bg-[#121214] transition-[width] duration-200 md:flex ${
          isRailCollapsed ? 'w-[64px]' : 'w-[228px]'
        }`}
      >
        <div className="flex items-center justify-between px-3 py-3">
          {!isRailCollapsed && (
            <span className="px-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#71717A]">
              Cinema Studio
            </span>
          )}
          <button
            type="button"
            onClick={() => setIsRailCollapsed((prev) => !prev)}
            aria-label={isRailCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#71717A] transition-colors hover:bg-[#1A1A1D] hover:text-[#F4F4F5]"
          >
            {isRailCollapsed ? (
              <PanelLeftOpen className="h-4 w-4" strokeWidth={1.75} />
            ) : (
              <PanelLeftClose className="h-4 w-4" strokeWidth={1.75} />
            )}
          </button>
        </div>

        <nav className="flex-1 space-y-1 px-2.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = navSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setNavSection(item.id)}
                className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium transition-colors ${
                  active
                    ? 'bg-[#1A1A1D] text-white'
                    : 'text-[#A1A1AA] hover:bg-[#1A1A1D]/60 hover:text-[#F4F4F5]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                {!isRailCollapsed && (
                  <>
                    <span className="flex-1 truncate">{item.label}</span>
                    {item.count !== undefined && item.count > 0 && (
                      <span className="font-mono text-[10px] tabular-nums text-[#71717A]">
                        {item.count}
                      </span>
                    )}
                  </>
                )}
              </button>
            );
          })}

          {!isRailCollapsed && (
            <div className="mt-4 border-t border-[#27272A] pt-4">
              {showNewProjectInput ? (
                <div className="space-y-2 px-1">
                  <input
                    type="text"
                    value={newProjectName}
                    onChange={(e) => setNewProjectName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleCreateProject();
                      if (e.key === 'Escape') setShowNewProjectInput(false);
                    }}
                    placeholder="Project name..."
                    autoFocus
                    className="w-full rounded-lg border border-[#3F3F46] bg-[#1A1A1D] px-2.5 py-1.5 text-[12px] text-[#F4F4F5] placeholder-[#71717A] focus:outline-none"
                  />
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={handleCreateProject}
                      className="flex-1 rounded-md bg-[#DDF900] py-1 text-[11px] font-bold text-[#09090B] hover:bg-[#CBE600]"
                    >
                      Create
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowNewProjectInput(false)}
                      className="rounded-md border border-[#27272A] px-2 py-1 text-[11px] text-[#A1A1AA] hover:text-[#F4F4F5]"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowNewProjectInput(true)}
                  className="flex w-full items-center gap-2 rounded-lg border border-dashed border-[#3F3F46] px-2.5 py-2 text-[12px] font-medium text-[#A1A1AA] transition-colors hover:border-white hover:text-[#F4F4F5]"
                >
                  <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                  <span>New project</span>
                </button>
              )}

              {projects.length > 0 && (
                <div className="mt-2.5 space-y-0.5">
                  {projects.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setActiveProjectId(p.id);
                        setNavSection('projects');
                      }}
                      className={`flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-[12px] transition-colors ${
                        navSection === 'projects' && activeProjectId === p.id
                          ? 'bg-[#1A1A1D] text-white'
                          : 'text-[#71717A] hover:bg-[#1A1A1D]/50 hover:text-[#A1A1AA]'
                      }`}
                    >
                      <span className="truncate">{p.name}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </nav>
      </aside>

      {/* Main Scrollable Pro Canvas */}
      <main className="studio-scrollbar relative flex-1 overflow-y-auto px-4 py-6 sm:px-8 sm:py-8">
        {/* Mobile section strip */}
        <div className="mb-5 flex gap-1.5 overflow-x-auto no-scrollbar md:hidden">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setNavSection(item.id)}
              className={`shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-[12px] font-semibold ${
                navSection === item.id
                  ? 'bg-white text-[#09090B]'
                  : 'border border-[#27272A] bg-[#121214] text-[#A1A1AA]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {navSection === 'home' && (
          <div className="mx-auto flex max-w-[1100px] flex-col items-center space-y-7">
            {/* 3-Card Overlapping Showcase Header */}
            <div className="flex flex-col items-center pt-2 text-center">
              <div className="relative mb-7 flex h-[170px] w-[300px] items-center justify-center sm:h-[205px] sm:w-[420px]">
                {/* Left tilted card */}
                <div className="absolute left-0 top-5 h-[145px] w-[112px] -rotate-12 overflow-hidden rounded-xl border border-[#27272A] bg-[#1A1A1D] shadow-2xl sm:h-[175px] sm:w-[140px]">
                  <img
                    src={HERO_SHOWCASE_CARDS[0].src}
                    alt={HERO_SHOWCASE_CARDS[0].title}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover opacity-85"
                  />
                </div>
                {/* Right tilted card */}
                <div className="absolute right-0 top-5 h-[145px] w-[112px] rotate-12 overflow-hidden rounded-xl border border-[#27272A] bg-[#1A1A1D] shadow-2xl sm:h-[175px] sm:w-[140px]">
                  <img
                    src={HERO_SHOWCASE_CARDS[2].src}
                    alt={HERO_SHOWCASE_CARDS[2].title}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover opacity-85"
                  />
                </div>
                {/* Center dominant card */}
                <div className="relative z-10 h-[160px] w-[195px] overflow-hidden rounded-xl border-[1.5px] border-white/80 bg-[#1A1A1D] shadow-2xl sm:h-[195px] sm:w-[248px]">
                  <img
                    src={HERO_SHOWCASE_CARDS[1].src}
                    alt={HERO_SHOWCASE_CARDS[1].title}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent px-3 py-2 text-left">
                    <p className="text-[11px] font-semibold text-white">
                      {HERO_SHOWCASE_CARDS[1].title}
                    </p>
                    <p className="font-mono text-[9px] text-[#A1A1AA]">
                      {HERO_SHOWCASE_CARDS[1].meta}
                    </p>
                  </div>
                </div>
              </div>

              <h1 className="max-w-2xl text-[28px] font-bold uppercase tracking-[-0.03em] text-[#F4F4F5] sm:text-[42px] sm:leading-[1.05] [text-wrap:balance]">
                BRING YOUR STORIES TO LIFE
              </h1>
              <p className="mt-2.5 text-[13px] text-[#71717A]">
                Direct references, genre, camera optics, color grade, and lighting from one studio dock.
              </p>
            </div>

            {/* Floating Pro Composer Dock */}
            <ProComposerDock
              mode={composerMode}
              onModeChange={setComposerMode}
              prompt={prompt}
              onPromptChange={setPrompt}
              videoModel={videoModel}
              onVideoModelChange={setVideoModel}
              imageModel={imageModel}
              onImageModelChange={setImageModel}
              videoResolution={videoResolution}
              onVideoResolutionChange={setVideoResolution}
              imageResolution={imageResolution}
              onImageResolutionChange={setImageResolution}
              aspectRatio={aspectRatio}
              onAspectRatioChange={setAspectRatio}
              duration={duration}
              onDurationChange={setDuration}
              audioOn={audioOn}
              onToggleAudio={() => setAudioOn((prev) => !prev)}
              batchCount={batchCount}
              onBatchCountChange={setBatchCount}
              activeReferencesCount={activeElementIds.length}
              filmSetup={filmSetup}
              camera={camera}
              selectedPalette={selectedPalette}
              selectedLighting={selectedLighting}
              isGenerating={isGenerating}
              onOpenModal={handleOpenModal}
              onUploadReferenceFile={handleUploadReferenceFile}
              onGenerate={handleGenerate}
              videoRegistryModels={videoRegistryModels}
              imageRegistryModels={imageRegistryModels}
            />

            {/* Progress Card while Generating */}
            {isGenerating && (
              <div className="w-full max-w-[1040px] rounded-2xl border border-[#27272A] bg-[#121214] p-6">
                <div className="flex items-baseline justify-between gap-4">
                  <span className="text-[14px] font-semibold text-[#F4F4F5]">{genStage}</span>
                  <span className="font-mono text-[13px] tabular-nums text-[#DDF900]">
                    {genProgress}%
                  </span>
                </div>
                <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#27272A]">
                  <div
                    className="h-full rounded-full bg-[#DDF900] transition-[width] duration-150 ease-out"
                    style={{width: `${genProgress}%`}}
                  />
                </div>
              </div>
            )}

            {/* Latest Mock Generated Result Card + Compiled Prompt Readout */}
            {!isGenerating && latestResult && (
              <article className="w-full max-w-[1040px] overflow-hidden rounded-2xl border border-[#27272A] bg-[#121214]">
                <div className="grid grid-cols-1 lg:grid-cols-[1.2fr_1fr]">
                  <div className="relative bg-[#0D0D0F]">
                    <img
                      src={latestResult.visualSrc}
                      alt={latestResult.visualTitle}
                      referrerPolicy="no-referrer"
                      className="h-full max-h-[380px] w-full object-cover"
                    />
                    <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/85 via-black/40 to-transparent px-4 py-3">
                      <span className="font-mono text-[11px] font-medium tabular-nums text-white">
                        {latestResult.mode.toUpperCase()} · {latestResult.aspectRatio} ·{' '}
                        {latestResult.resolution}
                        {latestResult.duration ? ` · ${latestResult.duration}` : ''}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleToggleFavoriteGen(latestResult.id)}
                          aria-label="Favorite generation"
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/20 bg-black/50 text-white hover:bg-black/80"
                        >
                          <Heart
                            className={`h-3.5 w-3.5 ${latestResult.isFavorite ? 'fill-[#DDF900] text-[#DDF900]' : ''}`}
                            strokeWidth={1.75}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            downloadUrlAsFile(latestResult.visualSrc, latestResult.visualTitle).then(
                              (fn) => onNotify(`Downloaded ${fn}`),
                            )
                          }
                          aria-label="Download result"
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/20 bg-black/50 text-white hover:bg-black/80"
                        >
                          <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Compiled Prompt Readout */}
                  <div className="flex flex-col justify-between gap-4 p-5">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <h2 className="text-[14px] font-semibold text-[#F4F4F5]">
                            {latestResult.visualTitle}
                          </h2>
                          <p className="font-mono text-[11px] text-[#71717A]">
                            {latestResult.model} · {formatRelativeTimestamp(latestResult.createdAt)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyPrompt(latestResult.id, latestResult.compiledPrompt)
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#27272A] bg-[#1A1A1D] px-2.5 py-1.5 text-[11px] font-medium text-[#A1A1AA] hover:border-[#3F3F46] hover:text-[#F4F4F5]"
                        >
                          {copiedId === latestResult.id ? (
                            <Check className="h-3 w-3 text-[#DDF900]" strokeWidth={2.5} />
                          ) : (
                            <Copy className="h-3 w-3" strokeWidth={1.75} />
                          )}
                          {copiedId === latestResult.id ? 'Copied' : 'Copy prompt'}
                        </button>
                      </div>

                      <div className="rounded-xl border border-[#27272A] bg-[#09090B] p-3.5">
                        <span className="mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.1em] text-[#71717A]">
                          Compiled Backend Prompt
                        </span>
                        <p className="font-mono text-[11px] leading-relaxed text-[#E4E4E7]">
                          {latestResult.compiledPrompt}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-[#27272A] pt-3 font-mono text-[10px] text-[#71717A]">
                      <span>Refs: {latestResult.summary.references}</span>
                      <span>·</span>
                      <span>Film: {latestResult.summary.filmSetup}</span>
                      <span>·</span>
                      <span>Cam: {latestResult.summary.camera}</span>
                      <span>·</span>
                      <span>Grade: {latestResult.summary.colorPalette}</span>
                      <span>·</span>
                      <span>Light: {latestResult.summary.lighting}</span>
                    </div>
                  </div>
                </div>
              </article>
            )}
          </div>
        )}

        {/* My generations / My favorites / Projects */}
        {(navSection === 'generations' ||
          navSection === 'favorites' ||
          navSection === 'projects') && (
          <div className="mx-auto max-w-[1100px] space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-[20px] font-bold tracking-[-0.02em] text-[#F4F4F5]">
                  {navSection === 'favorites'
                    ? 'My favorites'
                    : navSection === 'projects'
                      ? projects.find((p) => p.id === activeProjectId)?.name ?? 'Projects'
                      : 'My generations'}
                </h1>
                <p className="mt-0.5 text-[12px] text-[#71717A]">
                  {displayedGenerations.length} saved output
                  {displayedGenerations.length === 1 ? '' : 's'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setNavSection('home')}
                className="rounded-lg bg-[#DDF900] px-4 py-2 text-[12px] font-bold text-[#09090B] hover:bg-[#CBE600]"
              >
                New Generation
              </button>
            </div>

            {displayedGenerations.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#27272A] bg-[#121214] p-12 text-center">
                <p className="text-[14px] font-medium text-[#F4F4F5]">No outputs here yet</p>
                <p className="mt-1 text-[12px] text-[#71717A]">
                  Return to Home and click GENERATE to build your cinema reel.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {displayedGenerations.map((g) => (
                  <article
                    key={g.id}
                    className="overflow-hidden rounded-xl border border-[#27272A] bg-[#121214]"
                  >
                    <div className="relative aspect-video overflow-hidden bg-[#0D0D0F]">
                      <img
                        src={g.visualSrc}
                        alt={g.visualTitle}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => handleToggleFavoriteGen(g.id)}
                        aria-label="Toggle favorite"
                        className="absolute right-2.5 top-2.5 flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/85"
                      >
                        <Heart
                          className={`h-3.5 w-3.5 ${g.isFavorite ? 'fill-[#DDF900] text-[#DDF900]' : ''}`}
                          strokeWidth={1.75}
                        />
                      </button>
                    </div>
                    <div className="space-y-2 p-3.5">
                      <p className="line-clamp-2 font-mono text-[11px] leading-relaxed text-[#E4E4E7]">
                        {g.compiledPrompt}
                      </p>
                      <div className="flex items-center justify-between text-[10px] font-mono text-[#71717A]">
                        <span>
                          {g.mode} · {g.aspectRatio} · {g.resolution}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setGenerations((prev) => prev.filter((item) => item.id !== g.id))
                          }
                          aria-label="Delete generation"
                          className="text-[#71717A] hover:text-[#F4F4F5]"
                        >
                          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}

        {/* My elements view */}
        {navSection === 'elements' && (
          <div className="mx-auto max-w-[1100px] space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-[20px] font-bold tracking-[-0.02em] text-[#F4F4F5]">
                  My elements
                </h1>
                <p className="mt-0.5 text-[12px] text-[#71717A]">
                  Reusable @Characters, @Locations, and @Props saved in this browser
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleOpenModal('elements', 'characters')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#DDF900] px-4 py-2 text-[12px] font-bold text-[#09090B] hover:bg-[#CBE600]"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={2.5} />
                New element
              </button>
            </div>

            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {elements.map((el) => {
                const active = activeElementIds.includes(el.id);
                return (
                  <button
                    key={el.id}
                    type="button"
                    onClick={() => {
                      handleToggleElement(el);
                      setNavSection('home');
                    }}
                    className={`group relative overflow-hidden rounded-xl bg-[#121214] text-left transition-colors ${
                      active
                        ? 'border-[1.5px] border-white'
                        : 'border border-[#27272A] hover:border-[#52525B]'
                    }`}
                  >
                    <div className="relative aspect-[3/4]">
                      <img
                        src={el.thumbnail}
                        alt={el.name}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent p-3 pt-10">
                        <p className="font-mono text-[12px] font-semibold text-white">@{el.tag}</p>
                        <p className="mt-0.5 line-clamp-1 text-[10px] text-[#A1A1AA]">
                          {el.description}
                        </p>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </main>

      {/* ===================== 5 INTERACTIVE MODALS ===================== */}
      <ElementsModal
        isOpen={openModal === 'elements'}
        initialCategory={elementsModalCategory}
        initialSourceTab={elementsModalSourceTab}
        elements={elements}
        activeElementIds={activeElementIds}
        generations={generations}
        onClose={() => setOpenModal(null)}
        onResetAll={() => {
          setActiveElementIds([]);
          onNotify('References reset', 'All attached elements cleared.');
        }}
        onToggleElement={handleToggleElement}
        onCreateElement={handleCreateElement}
        onToggleLikeElement={handleToggleLikeElement}
        onUploadFile={handleUploadReferenceFile}
        imageRegistryModels={imageRegistryModels}
      />

      <FilmSetupModal
        isOpen={openModal === 'filmSetup'}
        value={filmSetup}
        onChange={setFilmSetup}
        onClose={() => setOpenModal(null)}
        onResetAll={() => {
          setFilmSetup(DEFAULT_FILM_SETUP);
          onNotify('Film setup reset', 'Genre, era, and tempo restored to defaults.');
        }}
      />

      <CameraModal
        isOpen={openModal === 'camera'}
        allowMovement={composerMode === InputMode.Video}
        value={camera}
        onChange={setCamera}
        onAppendMovementTag={handleAppendMovementTag}
        onClose={() => setOpenModal(null)}
        onResetAll={() => {
          setCamera(DEFAULT_CAMERA);
          onNotify('Camera reset', 'Camera, lens, aperture, and movements set to Auto.');
        }}
      />

      <ColorPaletteModal
        isOpen={openModal === 'colorPalette'}
        palettes={palettes}
        selectedId={selectedPaletteId}
        onSelect={(palette) => setSelectedPaletteId(palette?.id ?? null)}
        onCreatePalette={(created) => {
          setPalettes((prev) => [created, ...prev]);
          onNotify('Palette saved', created.name);
        }}
        onClose={() => setOpenModal(null)}
        onResetAll={() => {
          setSelectedPaletteId(null);
          onNotify('Color palette reset', 'Restored to Auto grading.');
        }}
      />

      <LightingModal
        isOpen={openModal === 'lighting'}
        presets={lightingPresets}
        selectedId={selectedLightingId}
        onSelect={(preset) => setSelectedLightingId(preset.id)}
        onCreatePreset={(created) => {
          setLightingPresets((prev) => [created, ...prev]);
          onNotify('Lighting preset saved', created.name);
        }}
        onClose={() => setOpenModal(null)}
        onResetAll={() => {
          setSelectedLightingId('auto');
          onNotify('Lighting reset', 'Restored to Auto lighting.');
        }}
      />
    </div>
  );
}
