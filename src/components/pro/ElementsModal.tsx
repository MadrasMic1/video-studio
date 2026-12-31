import {
  ArrowLeft,
  Check,
  ChevronDown,
  Heart,
  MapPin,
  Package,
  Plus,
  Upload,
  User,
} from 'lucide-react';
import {ChangeEvent, useEffect, useMemo, useRef, useState} from 'react';
import {CINEMA_IMAGES} from '../../data/cinemaPresets';
import {
  ElementCategory,
  ElementSourceTab,
  ProGenerationResult,
  RegistryModel,
  StudioElement,
} from '../../types/studio';
import {CinemaModalShell} from './CinemaModalShell';

interface ElementsModalProps {
  isOpen: boolean;
  initialCategory?: ElementCategory;
  initialSourceTab?: ElementSourceTab;
  elements: StudioElement[];
  activeElementIds: string[];
  generations: ProGenerationResult[];
  onClose: () => void;
  onResetAll: () => void;
  onToggleElement: (element: StudioElement) => void;
  onCreateElement: (element: StudioElement) => void;
  onToggleLikeElement: (id: string) => void;
  onUploadFile?: (file: File) => void;
  imageRegistryModels?: RegistryModel[];
}

const SOURCE_TABS: {id: ElementSourceTab; label: string}[] = [
  {id: 'uploads', label: 'Uploads'},
  {id: 'presets', label: 'Presets'},
  {id: 'elements', label: 'Elements'},
  {id: 'generations', label: 'Generations'},
  {id: 'liked', label: 'Liked'},
];

const CATEGORIES: {id: ElementCategory; label: string}[] = [
  {id: 'all', label: '@ All'},
  {id: 'characters', label: 'Characters'},
  {id: 'locations', label: 'Locations'},
  {id: 'props', label: 'Props'},
];

const BUILDER_IMAGE_MODELS: string[] = [
  'Soul Cinema',
  'Flux.1 Pro',
  'SDXL',
  'Imagen 3',
];

const GENERATED_PREVIEW_POOL: {keywords: string[]; src: string}[] = [
  {keywords: ['detective', 'noir', 'rain', 'coat', 'man', 'hat'], src: CINEMA_IMAGES.noir},
  {keywords: ['sci-fi', 'scifi', 'space', 'astronaut', 'suit', 'future'], src: CINEMA_IMAGES.scifi},
  {keywords: ['car', 'coupe', 'night', 'drive', 'vehicle'], src: CINEMA_IMAGES.coupe},
  {keywords: ['silhouette', 'door', 'shadow', 'dark', 'figure'], src: CINEMA_IMAGES.silhouette},
  {keywords: ['window', 'golden', 'warm', 'sun', 'chair', 'room'], src: CINEMA_IMAGES.goldenWindow},
  {keywords: ['architecture', 'building', 'concrete', 'pavilion'], src: CINEMA_IMAGES.architecture},
  {keywords: ['desert', 'rock', 'monolith', 'fog', 'mountain'], src: CINEMA_IMAGES.monolith},
  {keywords: ['ocean', 'sea', 'cliff', 'coast', 'wave'], src: CINEMA_IMAGES.coastal},
  {keywords: ['woman', 'portrait', 'model', 'editorial', 'mara', 'elena'], src: CINEMA_IMAGES.portrait},
];

export function ElementsModal({
  isOpen,
  initialCategory = 'all',
  initialSourceTab = 'elements',
  elements,
  activeElementIds,
  generations,
  onClose,
  onResetAll,
  onToggleElement,
  onCreateElement,
  onToggleLikeElement,
  onUploadFile,
  imageRegistryModels,
}: ElementsModalProps) {
  const [activeSourceTab, setActiveSourceTab] = useState<ElementSourceTab>(initialSourceTab);
  const [category, setCategory] = useState<ElementCategory>(initialCategory);
  const [isBuilding, setIsBuilding] = useState(false);

  // Character Sheet Builder state
  const [newName, setNewName] = useState('');
  const [builderModel, setBuilderModel] = useState<string>(BUILDER_IMAGE_MODELS[0]);
  const [builderPrompt, setBuilderPrompt] = useState('');
  const [newPreviewUrl, setNewPreviewUrl] = useState<string>(CINEMA_IMAGES.portrait);
  const [hasCustomUpload, setHasCustomUpload] = useState(false);
  const [isGeneratingElement, setIsGeneratingElement] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const quickUploadRef = useRef<HTMLInputElement>(null);
  const genTimeoutRef = useRef<number | null>(null);
  const saveTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    if (isOpen) {
      setActiveSourceTab(initialSourceTab);
      setCategory(initialCategory);
      setIsBuilding(false);
    }
  }, [isOpen, initialSourceTab, initialCategory]);

  useEffect(() => {
    if (!imageRegistryModels || imageRegistryModels.length === 0) return;
    const currentValid = imageRegistryModels.some(
      (m) => m.name === builderModel && m.compatible,
    );
    if (!currentValid) {
      const preferred =
        imageRegistryModels.find((m) => m.compatible && m.recommended) ??
        imageRegistryModels.find((m) => m.compatible);
      if (preferred) setBuilderModel(preferred.name);
    }
  }, [imageRegistryModels, builderModel]);

  useEffect(() => {
    return () => {
      if (genTimeoutRef.current) window.clearTimeout(genTimeoutRef.current);
      if (saveTimeoutRef.current) window.clearTimeout(saveTimeoutRef.current);
    };
  }, []);

  const handleOpenBuilder = () => {
    setIsGeneratingElement(false);
    setHasCustomUpload(false);
    setIsBuilding(true);
  };

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    setNewPreviewUrl(url);
    setHasCustomUpload(true);
    e.target.value = '';
  };

  const handleGenerateElement = () => {
    if (isGeneratingElement) return;
    if (genTimeoutRef.current) window.clearTimeout(genTimeoutRef.current);
    if (saveTimeoutRef.current) window.clearTimeout(saveTimeoutRef.current);

    setIsGeneratingElement(true);

    genTimeoutRef.current = window.setTimeout(() => {
      const combinedText = `${newName} ${builderPrompt}`.toLowerCase();
      const matched = GENERATED_PREVIEW_POOL.find((entry) =>
        entry.keywords.some((kw) => combinedText.includes(kw)),
      );
      const fallback =
        GENERATED_PREVIEW_POOL[
          (elements.length + combinedText.length) % GENERATED_PREVIEW_POOL.length
        ];
      const finalThumbnail = hasCustomUpload
        ? newPreviewUrl
        : matched?.src ?? fallback.src;

      // Update the left preview card visibly first
      setNewPreviewUrl(finalThumbnail);

      const cleanName =
        newName.trim().replace(/[^a-zA-Z0-9_]/g, '') || `Character${elements.length + 1}`;
      const targetCategory: Exclude<ElementCategory, 'all'> =
        category === 'all' ? 'characters' : category;

      const created: StudioElement = {
        id: `el-${Date.now()}`,
        name: cleanName,
        tag: cleanName,
        category: targetCategory,
        thumbnail: finalThumbnail,
        description: builderPrompt.trim() || `Generated with ${builderModel}`,
        source: 'custom',
        isLiked: false,
      };

      saveTimeoutRef.current = window.setTimeout(() => {
        onCreateElement(created);
        onToggleElement(created);
        setNewName('');
        setBuilderPrompt('');
        setHasCustomUpload(false);
        setIsGeneratingElement(false);
        setIsBuilding(false);
        setActiveSourceTab('elements');
      }, 420);
    }, 850);
  };

  const visibleElements = useMemo(() => {
    let base: StudioElement[] = [];

    if (activeSourceTab === 'generations') {
      base = generations.map((g) => ({
        id: `gen-ref-${g.id}`,
        name: g.visualTitle.replace(/\s+/g, ''),
        tag: g.visualTitle.replace(/\s+/g, ''),
        category: 'locations' as const,
        thumbnail: g.visualSrc,
        description: g.rawPrompt || g.visualTitle,
        source: 'upload' as const,
        isLiked: g.isFavorite,
      }));
    } else if (activeSourceTab === 'uploads') {
      base = elements.filter((el) => el.source === 'upload' || el.source === 'custom');
    } else if (activeSourceTab === 'presets') {
      base = elements.filter((el) => el.source === 'preset');
    } else if (activeSourceTab === 'liked') {
      base = elements.filter((el) => el.isLiked);
    } else {
      base = elements;
    }

    if (category === 'all') return base;
    return base.filter((el) => el.category === category);
  }, [activeSourceTab, category, elements, generations]);

  return (
    <CinemaModalShell
      isOpen={isOpen}
      onClose={() => {
        setIsBuilding(false);
        onClose();
      }}
      onResetAll={onResetAll}
      title="Elements & References"
      subtitle="Attach reusable @Characters, @Locations, and @Props directly into your prompt"
      maxWidthClass="max-w-[1060px]"
    >
      {/* Top tab strip */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-[#27272A] px-6 py-3">
        {SOURCE_TABS.map((tab) => {
          const active = activeSourceTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveSourceTab(tab.id);
                setIsBuilding(false);
              }}
              className={`whitespace-nowrap rounded-full px-4 py-1.5 text-[12px] font-semibold transition-colors ${
                active
                  ? 'bg-white text-[#09090B]'
                  : 'text-[#A1A1AA] hover:bg-[#1A1A1D] hover:text-[#F4F4F5]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className="flex min-h-[440px] flex-col md:flex-row">
        {/* Left category rail */}
        <aside className="flex shrink-0 gap-1 border-b border-[#27272A] p-4 md:w-48 md:flex-col md:border-b-0 md:border-r">
          {CATEGORIES.map((cat) => {
            const active = category === cat.id;
            const Icon =
              cat.id === 'characters'
                ? User
                : cat.id === 'locations'
                  ? MapPin
                  : cat.id === 'props'
                    ? Package
                    : null;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setCategory(cat.id);
                  setIsBuilding(false);
                }}
                className={`flex items-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-left text-[13px] font-medium transition-colors ${
                  active
                    ? 'bg-[#1A1A1D] text-white'
                    : 'text-[#A1A1AA] hover:bg-[#1A1A1D]/60 hover:text-[#F4F4F5]'
                }`}
              >
                {Icon && <Icon className="h-3.5 w-3.5" strokeWidth={1.75} />}
                {cat.label}
              </button>
            );
          })}

          <div className="mt-auto hidden pt-4 md:block">
            <p className="font-mono text-[11px] tabular-nums text-[#71717A]">
              Attached: {activeElementIds.length}/50
            </p>
          </div>
        </aside>

        {/* Main grid or Character Sheet Builder */}
        <div className="min-w-0 flex-1 p-6">
          {isBuilding ? (
            <div className="space-y-5">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    if (genTimeoutRef.current) window.clearTimeout(genTimeoutRef.current);
                    if (saveTimeoutRef.current) window.clearTimeout(saveTimeoutRef.current);
                    setIsGeneratingElement(false);
                    setIsBuilding(false);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#27272A] bg-[#1A1A1D] px-3 py-1.5 text-[12px] font-medium text-[#A1A1AA] transition-colors hover:border-[#3F3F46] hover:text-[#F4F4F5]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
                  Back
                </button>
                <div>
                  <h3 className="text-[15px] font-semibold text-[#F4F4F5]">
                    Character Sheet Builder
                  </h3>
                  <p className="text-[12px] text-[#71717A]">
                    Upload a reference or generate a reusable @Element
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-[240px_1fr]">
                {/* Left Column: Upload Reference Image */}
                <div className="space-y-3">
                  <div className="relative overflow-hidden rounded-xl border border-[#27272A] bg-[#1A1A1D]">
                    <img
                      src={newPreviewUrl}
                      alt="Element preview"
                      referrerPolicy="no-referrer"
                      className={`aspect-[3/4] w-full object-cover transition-opacity duration-200 ${
                        isGeneratingElement ? 'opacity-45' : 'opacity-100'
                      }`}
                    />
                    {isGeneratingElement && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/40 px-4 text-center">
                        <div className="mb-2.5 h-5 w-5 animate-spin rounded-full border-2 border-[#27272A] border-t-[#DDF900]" />
                        <span className="font-mono text-[11px] font-medium text-[#F4F4F5]">
                          Generating...
                        </span>
                      </div>
                    )}
                    <input
                      ref={fileRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={handleFileUpload}
                    />
                    <button
                      type="button"
                      disabled={isGeneratingElement}
                      onClick={() => fileRef.current?.click()}
                      className="absolute inset-x-3 bottom-3 inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/20 bg-black/75 px-3 py-2 text-[12px] font-medium text-white backdrop-blur-sm transition-colors hover:bg-black/90 disabled:opacity-50"
                    >
                      <Upload className="h-3.5 w-3.5" strokeWidth={1.75} />
                      Upload reference
                    </button>
                  </div>
                </div>

                {/* Right Column: Name, Image Generation Model, Prompt, Generate */}
                <div className="flex flex-col justify-between gap-4">
                  <div className="space-y-4">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="builder-element-name"
                        className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#71717A]"
                      >
                        NAME
                      </label>
                      <input
                        id="builder-element-name"
                        type="text"
                        value={newName}
                        onChange={(e) => setNewName(e.target.value)}
                        placeholder="e.g. Mara, DetectiveVance"
                        className="w-full rounded-lg border border-[#27272A] bg-[#1A1A1D] px-3.5 py-2.5 text-[13px] text-[#F4F4F5] placeholder-[#71717A] transition-colors focus:border-white/50 focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="builder-image-model"
                        className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#71717A]"
                      >
                        IMAGE GENERATION MODEL
                      </label>
                      <div className="relative">
                        <select
                          id="builder-image-model"
                          value={builderModel}
                          onChange={(e) => setBuilderModel(e.target.value)}
                          title={
                            imageRegistryModels?.find((m) => m.name === builderModel)
                              ?.disabled_reason ?? undefined
                          }
                          className="w-full appearance-none rounded-lg border border-[#27272A] bg-[#1A1A1D] py-2.5 pl-3.5 pr-9 text-[13px] font-medium text-[#F4F4F5] transition-colors hover:bg-[#222226] focus:border-white/50 focus:outline-none"
                        >
                          {imageRegistryModels && imageRegistryModels.length > 0
                            ? imageRegistryModels.map((m) => (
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
                            : BUILDER_IMAGE_MODELS.map((modelName) => (
                                <option
                                  key={modelName}
                                  value={modelName}
                                  className="bg-[#1A1A1D] text-[#F4F4F5]"
                                >
                                  {modelName}
                                </option>
                              ))}
                        </select>
                        <ChevronDown
                          className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#71717A]"
                          strokeWidth={1.75}
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="builder-element-prompt"
                        className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#71717A]"
                      >
                        PROMPT
                      </label>
                      <textarea
                        id="builder-element-prompt"
                        rows={5}
                        value={builderPrompt}
                        onChange={(e) => setBuilderPrompt(e.target.value)}
                        placeholder="Describe the character or element..."
                        className="w-full resize-none rounded-lg border border-[#27272A] bg-[#1A1A1D] px-3.5 py-2.5 text-[13px] leading-relaxed text-[#F4F4F5] placeholder-[#71717A] transition-colors focus:border-white/50 focus:outline-none"
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleGenerateElement}
                    disabled={isGeneratingElement}
                    className="flex w-full items-center justify-center rounded-lg bg-[#DDF900] px-5 py-3 text-[13px] font-bold uppercase tracking-[0.06em] text-[#09090B] transition-colors hover:bg-[#CBE600] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {isGeneratingElement ? 'GENERATING...' : 'GENERATE'}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-4">
              {/* Upload reference card shown directly on the Uploads tab */}
              {activeSourceTab === 'uploads' && onUploadFile && (
                <>
                  <input
                    ref={quickUploadRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) onUploadFile(file);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => quickUploadRef.current?.click()}
                    className="flex aspect-[3/4] flex-col items-center justify-center gap-2.5 rounded-xl border border-dashed border-[#DDF900]/70 bg-[#1A1A1D] p-4 text-center transition-colors hover:border-[#DDF900] hover:bg-[#222226]"
                  >
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#DDF900] text-[#09090B]">
                      <Upload className="h-5 w-5" strokeWidth={2} />
                    </span>
                    <span className="text-[13px] font-semibold text-[#F4F4F5]">
                      Upload reference
                    </span>
                    <span className="text-[11px] text-[#71717A]">PNG, JPG, WebP</span>
                  </button>
                </>
              )}

              {/* + New element card */}
              <button
                type="button"
                onClick={handleOpenBuilder}
                className="flex aspect-[3/4] flex-col items-center justify-center gap-2.5 rounded-xl border border-dashed border-[#3F3F46] bg-[#1A1A1D] p-4 text-center transition-colors hover:border-white hover:bg-[#222226]"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-full border border-[#3F3F46] bg-[#121214] text-[#F4F4F5]">
                  <Plus className="h-5 w-5" strokeWidth={1.75} />
                </span>
                <span className="text-[13px] font-semibold text-[#F4F4F5]">New element</span>
                <span className="text-[11px] text-[#71717A]">Character Sheet Builder</span>
              </button>

              {visibleElements.map((el) => {
                const isSelected = activeElementIds.includes(el.id);
                return (
                  <div
                    key={el.id}
                    className={`group relative overflow-hidden rounded-xl bg-[#1A1A1D] text-left transition-colors ${
                      isSelected
                        ? 'border-[1.5px] border-white'
                        : 'border border-[#27272A] hover:border-[#52525B]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onToggleElement(el)}
                      className="block w-full text-left"
                    >
                      <div className="relative aspect-[3/4] w-full overflow-hidden">
                        <img
                          src={el.thumbnail}
                          alt={el.name}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent p-3 pt-10">
                          <p className="truncate font-mono text-[12px] font-semibold text-white">
                            @{el.tag}
                          </p>
                          <p className="mt-0.5 line-clamp-1 text-[10px] text-[#A1A1AA]">
                            {el.description}
                          </p>
                        </div>

                        {isSelected && (
                          <span className="absolute left-2.5 top-2.5 flex h-6 w-6 items-center justify-center rounded-full bg-[#DDF900] text-[#09090B]">
                            <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                          </span>
                        )}
                      </div>
                    </button>

                    {el.source !== 'upload' && (
                      <button
                        type="button"
                        onClick={() => onToggleLikeElement(el.id)}
                        aria-label={`Favorite ${el.name}`}
                        className="absolute right-2.5 top-2.5 flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white transition-colors hover:bg-black/80"
                      >
                        <Heart
                          className={`h-3.5 w-3.5 ${el.isLiked ? 'fill-[#DDF900] text-[#DDF900]' : ''}`}
                          strokeWidth={1.75}
                        />
                      </button>
                    )}
                  </div>
                );
              })}

              {visibleElements.length === 0 && (
                <div className="col-span-full py-12 text-center">
                  <p className="text-[13px] font-medium text-[#A1A1AA]">
                    No items found in this view yet.
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </CinemaModalShell>
  );
}
