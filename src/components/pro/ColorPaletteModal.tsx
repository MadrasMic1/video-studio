import {
  ArrowUpDown,
  Check,
  ChevronLeft,
  Copy,
  ImagePlus,
  Maximize2,
  Palette,
  Plus,
  RotateCcw,
  Search,
  Shuffle,
  X,
} from 'lucide-react';
import {
  ChangeEvent,
  DragEvent,
  PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {CINEMA_IMAGES} from '../../data/cinemaPresets';
import {ColorPalettePreset} from '../../types/studio';

interface ColorPaletteModalProps {
  isOpen: boolean;
  palettes: ColorPalettePreset[];
  selectedId: string | null;
  onSelect: (palette: ColorPalettePreset | null) => void;
  onCreatePalette: (palette: ColorPalettePreset) => void;
  onClose: () => void;
  onResetAll: () => void;
}

type ModalView = 'grid' | 'create';
type CreateTab = 'image' | 'wheel';
type SortMode = 'default' | 'az' | 'za';
type HarmonyType =
  | 'custom'
  | 'analogous'
  | 'complementary'
  | 'triadic'
  | 'tetradic'
  | 'split';

const DEFAULT_SWATCHES = ['#4A90E2', '#4B4AE2', '#4AD7E2', '#924AE2', '#4AE2A6'];
const MAX_SWATCH_SLOTS = 12;

const HARMONY_OPTIONS: {id: HarmonyType; label: string}[] = [
  {id: 'custom', label: 'Custom'},
  {id: 'analogous', label: 'Analogous'},
  {id: 'complementary', label: 'Complementary'},
  {id: 'triadic', label: 'Triadic'},
  {id: 'tetradic', label: 'Tetradic'},
  {id: 'split', label: 'Split-complementary'},
];

const HARMONY_OFFSETS: Record<Exclude<HarmonyType, 'custom'>, number[]> = {
  analogous: [0, 26, -24, 52, -48],
  complementary: [0, 180, 15, 195, -18],
  triadic: [0, 120, 240, 18, 138],
  tetradic: [0, 90, 180, 270, 32],
  split: [0, 150, 210, 22, -22],
};

/* ---------- Color Math Utilities ---------- */

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function hexToRgb(hex: string): [number, number, number] {
  const cleaned = hex.replace('#', '').trim();
  if (cleaned.length !== 6) return [128, 128, 128];
  const r = parseInt(cleaned.slice(0, 2), 16);
  const g = parseInt(cleaned.slice(2, 4), 16);
  const b = parseInt(cleaned.slice(4, 6), 16);
  return [
    Number.isNaN(r) ? 128 : r,
    Number.isNaN(g) ? 128 : g,
    Number.isNaN(b) ? 128 : b,
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

function hsvToRgb(h: number, s: number, v: number): [number, number, number] {
  const hue = ((h % 360) + 360) % 360;
  const c = v * s;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = v - c;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hue < 60) [r, g, b] = [c, x, 0];
  else if (hue < 120) [r, g, b] = [x, c, 0];
  else if (hue < 180) [r, g, b] = [0, c, x];
  else if (hue < 240) [r, g, b] = [0, x, c];
  else if (hue < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
}

function hsvToHex(h: number, s: number, v: number): string {
  const [r, g, b] = hsvToRgb(h, s, v);
  return rgbToHex(r, g, b);
}

function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === rn) h = 60 * (((gn - bn) / d) % 6);
    else if (max === gn) h = 60 * ((bn - rn) / d + 2);
    else h = 60 * ((rn - gn) / d + 4);
  }
  if (h < 0) h += 360;
  const s = max === 0 ? 0 : d / max;
  return [h, s, max];
}

function hexToHsv(hex: string): [number, number, number] {
  const [r, g, b] = hexToRgb(hex);
  return rgbToHsv(r, g, b);
}

function getContrastText(hex: string): string {
  const [r, g, b] = hexToRgb(hex);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.62 ? '#111113' : '#FFFFFF';
}

function generateHarmonyColors(
  baseHex: string,
  harmony: Exclude<HarmonyType, 'custom'>,
  count: number,
): string[] {
  const [h, s, v] = hexToHsv(baseHex);
  const offsets = HARMONY_OFFSETS[harmony];
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    if (i === 0) {
      out.push(baseHex.toUpperCase());
      continue;
    }
    const offset = offsets[i % offsets.length] + Math.floor(i / offsets.length) * 14;
    const satMod = clamp(s + (i % 2 === 0 ? 0.08 : -0.1), 0.25, 0.96);
    const valMod = clamp(v + (i % 3 === 0 ? -0.06 : i % 3 === 1 ? 0.05 : -0.02), 0.45, 0.96);
    out.push(hsvToHex(h + offset, satMod, valMod));
  }
  return out;
}

/** Expand a palette's core hex codes into a smooth 12-block horizontal color strip like the reference card */
function buildExpandedSwatchStrip(swatches: string[], targetCount = 12): string[] {
  if (swatches.length === 0) return [];
  if (swatches.length >= targetCount) return swatches.slice(0, targetCount);

  const result: string[] = [];
  for (let i = 0; i < targetCount; i++) {
    const t = (i / (targetCount - 1)) * (swatches.length - 1);
    const lo = Math.floor(t);
    const hi = Math.min(swatches.length - 1, lo + 1);
    const frac = t - lo;
    const [r1, g1, b1] = hexToRgb(swatches[lo]);
    const [r2, g2, b2] = hexToRgb(swatches[hi]);
    const r = r1 + (r2 - r1) * frac;
    const g = g1 + (g2 - g1) * frac;
    const b = b1 + (b2 - b1) * frac;
    // Slight step variation on intermediate blocks so each tile reads crisply
    const stepLift = i % 2 === 0 ? 0 : 8;
    result.push(rgbToHex(r + stepLift, g + stepLift, b + stepLift));
  }
  return result;
}

/** Extract 5 distinct dominant colors from an uploaded image using an offscreen canvas */
async function extractDominantColorsFromImage(imageUrl: string): Promise<string[]> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const size = 64;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(DEFAULT_SWATCHES);
          return;
        }
        ctx.drawImage(img, 0, 0, size, size);
        const {data} = ctx.getImageData(0, 0, size, size);
        const buckets = new Map<string, {count: number; r: number; g: number; b: number}>();

        for (let i = 0; i < data.length; i += 16) {
          const alpha = data[i + 3];
          if (alpha < 120) continue;
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          // Quantize into 24-step buckets
          const kr = Math.floor(r / 24);
          const kg = Math.floor(g / 24);
          const kb = Math.floor(b / 24);
          const key = `${kr}-${kg}-${kb}`;
          const existing = buckets.get(key);
          if (existing) {
            existing.count += 1;
            existing.r += r;
            existing.g += g;
            existing.b += b;
          } else {
            buckets.set(key, {count: 1, r, g, b});
          }
        }

        const sorted = [...buckets.values()]
          .sort((a, b) => b.count - a.count)
          .map((item) => ({
            r: item.r / item.count,
            g: item.g / item.count,
            b: item.b / item.count,
          }));

        const picked: {r: number; g: number; b: number}[] = [];
        for (const c of sorted) {
          const isDistinct = picked.every((p) => {
            const dr = p.r - c.r;
            const dg = p.g - c.g;
            const db = p.b - c.b;
            return Math.sqrt(dr * dr + dg * dg + db * db) > 52;
          });
          if (isDistinct) picked.push(c);
          if (picked.length === 5) break;
        }

        while (picked.length < 5 && sorted[picked.length]) {
          picked.push(sorted[picked.length]);
        }

        resolve(
          picked.length > 0
            ? picked.map((c) => rgbToHex(c.r, c.g, c.b))
            : DEFAULT_SWATCHES,
        );
      } catch {
        resolve(DEFAULT_SWATCHES);
      }
    };
    img.onerror = () => resolve(DEFAULT_SWATCHES);
    img.src = imageUrl;
  });
}

function getPaletteGradeFilter(paletteId: string): string {
  const filters: Record<string, string> = {
    'teal-and-orange': 'contrast(1.12) saturate(1.22) hue-rotate(-6deg)',
    'kodak-2383': 'contrast(1.08) saturate(1.05) sepia(0.14)',
    'fuji-eterna-250d': 'contrast(0.94) saturate(0.82) brightness(1.04)',
    'technicolor-3-strip': 'contrast(1.16) saturate(1.48)',
    'bleach-bypass': 'contrast(1.32) saturate(0.38)',
    'vintage-70s-warmth': 'sepia(0.38) contrast(0.95) brightness(1.02) saturate(1.15)',
    'cyberpunk-neon': 'contrast(1.22) saturate(1.55) hue-rotate(18deg)',
    'matrix-green': 'sepia(0.45) hue-rotate(78deg) saturate(1.55) contrast(1.18)',
    'moonlight-indigo': 'saturate(1.15) hue-rotate(175deg) brightness(0.92) contrast(1.15)',
    'neon-noir': 'contrast(1.28) saturate(1.35) brightness(0.9)',
    'nordic-noir': 'saturate(0.55) contrast(1.06) brightness(0.96)',
    'pastel-symmetry': 'brightness(1.14) saturate(1.15) contrast(0.88)',
    'monochrome-high-contrast': 'grayscale(1) contrast(1.42)',
    'gothic-chiaroscuro': 'contrast(1.28) saturate(0.85) sepia(0.18) brightness(0.88)',
    'overcast-indie': 'contrast(0.9) saturate(0.68) brightness(1.05)',
    'golden-hour-glow': 'sepia(0.35) saturate(1.32) brightness(1.04)',
    'desert-sepia': 'sepia(0.58) contrast(1.06) saturate(1.05)',
    'emerald-forest': 'hue-rotate(36deg) saturate(1.15) contrast(1.08) brightness(0.96)',
    'mediterranean-summer': 'saturate(1.28) brightness(1.08) contrast(1.05)',
    'autumn-melancholy': 'sepia(0.32) saturate(1.1) contrast(1.06) hue-rotate(-14deg)',
  };
  return filters[paletteId] ?? 'none';
}

/* ---------- Harmony Icons (6 clean geometric diagrams matching reference) ---------- */

function HarmonyIcon({type}: {type: HarmonyType}) {
  if (type === 'custom') {
    return (
      <svg viewBox="0 0 28 28" className="h-6 w-6" fill="none">
        <circle cx="14" cy="14" r="10.5" stroke="currentColor" strokeOpacity="0.35" strokeWidth="1.2" />
        <circle cx="9.5" cy="10" r="1.7" fill="currentColor" />
        <circle cx="19" cy="11.5" r="1.7" fill="currentColor" />
        <circle cx="15.5" cy="20" r="1.7" fill="currentColor" />
      </svg>
    );
  }
  if (type === 'analogous') {
    return (
      <svg viewBox="0 0 28 28" className="h-6 w-6" fill="none">
        <circle cx="14" cy="14" r="10.5" stroke="currentColor" strokeOpacity="0.35" strokeWidth="1.2" />
        <line x1="14" y1="14" x2="14" y2="5.5" stroke="currentColor" strokeWidth="1.2" />
        <line x1="14" y1="14" x2="8.5" y2="7.8" stroke="currentColor" strokeWidth="1.2" />
        <line x1="14" y1="14" x2="19.5" y2="7.8" stroke="currentColor" strokeWidth="1.2" />
        <circle cx="14" cy="5.5" r="1.7" fill="currentColor" />
        <circle cx="8.5" cy="7.8" r="1.5" fill="currentColor" />
        <circle cx="19.5" cy="7.8" r="1.5" fill="currentColor" />
      </svg>
    );
  }
  if (type === 'complementary') {
    return (
      <svg viewBox="0 0 28 28" className="h-6 w-6" fill="none">
        <circle cx="14" cy="14" r="10.5" stroke="currentColor" strokeOpacity="0.35" strokeWidth="1.2" />
        <line x1="14" y1="5.5" x2="14" y2="22.5" stroke="currentColor" strokeWidth="1.2" />
        <circle cx="14" cy="5.5" r="1.7" fill="currentColor" />
        <circle cx="14" cy="22.5" r="1.7" fill="currentColor" />
      </svg>
    );
  }
  if (type === 'triadic') {
    return (
      <svg viewBox="0 0 28 28" className="h-6 w-6" fill="none">
        <circle cx="14" cy="14" r="10.5" stroke="currentColor" strokeOpacity="0.35" strokeWidth="1.2" />
        <line x1="14" y1="14" x2="14" y2="5.5" stroke="currentColor" strokeWidth="1.2" />
        <line x1="14" y1="14" x2="6.8" y2="18.2" stroke="currentColor" strokeWidth="1.2" />
        <line x1="14" y1="14" x2="21.2" y2="18.2" stroke="currentColor" strokeWidth="1.2" />
        <circle cx="14" cy="5.5" r="1.7" fill="currentColor" />
        <circle cx="6.8" cy="18.2" r="1.6" fill="currentColor" />
        <circle cx="21.2" cy="18.2" r="1.6" fill="currentColor" />
      </svg>
    );
  }
  if (type === 'tetradic') {
    return (
      <svg viewBox="0 0 28 28" className="h-6 w-6" fill="none">
        <circle cx="14" cy="14" r="10.5" stroke="currentColor" strokeOpacity="0.35" strokeWidth="1.2" />
        <rect x="8.8" y="8.8" width="10.4" height="10.4" stroke="currentColor" strokeWidth="1.15" />
        <circle cx="8.8" cy="8.8" r="1.6" fill="currentColor" />
        <circle cx="19.2" cy="8.8" r="1.6" fill="currentColor" />
        <circle cx="8.8" cy="19.2" r="1.6" fill="currentColor" />
        <circle cx="19.2" cy="19.2" r="1.6" fill="currentColor" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 28 28" className="h-6 w-6" fill="none">
      <circle cx="14" cy="14" r="10.5" stroke="currentColor" strokeOpacity="0.35" strokeWidth="1.2" />
      <line x1="14" y1="14" x2="14" y2="5.5" stroke="currentColor" strokeWidth="1.2" />
      <line x1="14" y1="14" x2="9.4" y2="21.5" stroke="currentColor" strokeWidth="1.2" />
      <line x1="14" y1="14" x2="18.6" y2="21.5" stroke="currentColor" strokeWidth="1.2" />
      <circle cx="14" cy="5.5" r="1.7" fill="currentColor" />
      <circle cx="9.4" cy="21.5" r="1.6" fill="currentColor" />
      <circle cx="18.6" cy="21.5" r="1.6" fill="currentColor" />
    </svg>
  );
}

/* ---------- Interactive HSV Color Wheel Canvas ---------- */

interface ColorWheelPickerProps {
  colors: string[];
  activeIndex: number;
  harmony: HarmonyType;
  onSelectIndex: (idx: number) => void;
  onUpdateFromWheel: (idx: number, hex: string) => void;
}

function ColorWheelPicker({
  colors,
  activeIndex,
  harmony,
  onSelectIndex,
  onUpdateFromWheel,
}: ColorWheelPickerProps) {
  const wheelSize = 216;
  const radius = wheelSize / 2;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const draggingRef = useRef<number | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = wheelSize * dpr;
    canvas.height = wheelSize * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const img = ctx.createImageData(canvas.width, canvas.height);
    const data = img.data;
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
    const rMax = canvas.width / 2;

    for (let y = 0; y < canvas.height; y++) {
      for (let x = 0; x < canvas.width; x++) {
        const dx = x - cx;
        const dy = y - cy;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const idx = (y * canvas.width + x) * 4;
        if (dist > rMax) {
          data[idx + 3] = 0;
          continue;
        }
        const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
        const hue = (angle + 90 + 360) % 360;
        const sat = clamp(dist / rMax, 0, 1);
        const [r, g, b] = hsvToRgb(hue, sat, 0.96);
        data[idx] = r;
        data[idx + 1] = g;
        data[idx + 2] = b;
        data[idx + 3] = dist > rMax - 1.5 ? Math.round(((rMax - dist) / 1.5) * 255) : 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }, []);

  const pointerToHex = useCallback(
    (clientX: number, clientY: number): string => {
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return colors[0] ?? '#4A90E2';
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = clientX - cx;
      const dy = clientY - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const rMax = rect.width / 2;
      const sat = clamp(dist / rMax, 0, 1);
      const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
      const hue = (angle + 90 + 360) % 360;
      return hsvToHex(hue, sat, 0.94);
    },
    [colors],
  );

  const handleWheelPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const targetIdx = draggingRef.current !== null ? draggingRef.current : activeIndex;
    onUpdateFromWheel(targetIdx, pointerToHex(e.clientX, e.clientY));
    draggingRef.current = targetIdx;
  };

  const handleWheelPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (draggingRef.current === null) return;
    onUpdateFromWheel(draggingRef.current, pointerToHex(e.clientX, e.clientY));
  };

  const handleWheelPointerUp = () => {
    draggingRef.current = null;
  };

  return (
    <div
      className="relative mx-auto select-none touch-none"
      style={{width: wheelSize, height: wheelSize}}
      onPointerDown={handleWheelPointerDown}
      onPointerMove={handleWheelPointerMove}
      onPointerUp={handleWheelPointerUp}
      onPointerCancel={handleWheelPointerUp}
    >
      <canvas
        ref={canvasRef}
        className="h-full w-full cursor-crosshair rounded-full"
        style={{width: wheelSize, height: wheelSize}}
      />

      {colors.map((hex, i) => {
        const [h, s] = hexToHsv(hex);
        const rad = ((h - 90) * Math.PI) / 180;
        const dist = clamp(s, 0.04, 0.94) * (radius - 10);
        const left = radius + Math.cos(rad) * dist;
        const top = radius + Math.sin(rad) * dist;
        const isMain = i === activeIndex;
        const dotSize = isMain ? 22 : 16;

        return (
          <button
            key={`${i}-${harmony}`}
            type="button"
            aria-label={`Color handle ${i + 1}: ${hex}`}
            onPointerDown={(e) => {
              e.stopPropagation();
              draggingRef.current = i;
              onSelectIndex(i);
              e.currentTarget.parentElement?.setPointerCapture(e.pointerId);
            }}
            className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full transition-[width,height] duration-100"
            style={{
              left,
              top,
              width: dotSize,
              height: dotSize,
              backgroundColor: hex,
              border: isMain ? '2.5px solid #FFFFFF' : '1.75px solid rgba(255,255,255,0.9)',
              boxShadow: '0 2px 8px rgba(0,0,0,0.45)',
            }}
          />
        );
      })}
    </div>
  );
}

/* ---------- Main ColorPaletteModal Component ---------- */

export function ColorPaletteModal({
  isOpen,
  palettes,
  selectedId,
  onSelect,
  onCreatePalette,
  onClose,
  onResetAll,
}: ColorPaletteModalProps) {
  const [view, setView] = useState<ModalView>('grid');
  const [createTab, setCreateTab] = useState<CreateTab>('image');
  const [sortMode, setSortMode] = useState<SortMode>('default');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // New palette builder state
  const [customName, setCustomName] = useState('');
  const [draftColors, setDraftColors] = useState<string[]>(DEFAULT_SWATCHES);
  const [activeSwatchIdx, setActiveSwatchIdx] = useState(0);
  const [harmony, setHarmony] = useState<HarmonyType>('analogous');
  const [uploadedPreviewUrl, setUploadedPreviewUrl] = useState<string | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (view === 'create') {
          setView('grid');
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, view, onClose]);

  const filteredPalettes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = palettes.filter(
      (p) =>
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q),
    );
    if (sortMode === 'az') {
      list = [...list].sort((a, b) => a.name.localeCompare(b.name));
    } else if (sortMode === 'za') {
      list = [...list].sort((a, b) => b.name.localeCompare(a.name));
    }
    return list;
  }, [palettes, searchQuery, sortMode]);

  if (!isOpen) return null;

  const cycleSortMode = () => {
    setSortMode((prev) =>
      prev === 'default' ? 'az' : prev === 'az' ? 'za' : 'default',
    );
  };

  const resetBuilder = () => {
    setCustomName('');
    setDraftColors(DEFAULT_SWATCHES);
    setActiveSwatchIdx(0);
    setHarmony('analogous');
    setUploadedPreviewUrl(null);
  };

  const handleHeaderReset = () => {
    if (view === 'create') {
      resetBuilder();
    } else {
      setSearchQuery('');
      setSearchOpen(false);
      setSortMode('default');
      onResetAll();
    }
  };

  const handleImageFile = async (file: File) => {
    if (!file.type.startsWith('image/')) return;
    const url = URL.createObjectURL(file);
    setUploadedPreviewUrl(url);
    const extracted = await extractDominantColorsFromImage(url);
    setDraftColors(extracted);
    setActiveSwatchIdx(0);
    setHarmony('custom');
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void handleImageFile(file);
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void handleImageFile(file);
  };

  const handleApplyHarmony = (nextHarmony: HarmonyType) => {
    setHarmony(nextHarmony);
    if (nextHarmony === 'custom') return;
    const base = draftColors[activeSwatchIdx] ?? draftColors[0] ?? '#4A90E2';
    const next = generateHarmonyColors(base, nextHarmony, draftColors.length);
    setDraftColors(next);
    setActiveSwatchIdx(0);
  };

  const handleUpdateFromWheel = (idx: number, hex: string) => {
    if (idx === 0 && harmony !== 'custom') {
      setDraftColors(generateHarmonyColors(hex, harmony, draftColors.length));
    } else {
      setDraftColors((prev) => prev.map((c, i) => (i === idx ? hex : c)));
      if (idx !== 0) setHarmony('custom');
    }
    setActiveSwatchIdx(idx);
  };

  const handleRandomize = () => {
    const hue = Math.floor(Math.random() * 360);
    const sat = 0.58 + Math.random() * 0.34;
    const val = 0.72 + Math.random() * 0.24;
    const base = hsvToHex(hue, sat, val);
    const mode = harmony === 'custom' ? 'analogous' : harmony;
    setDraftColors(generateHarmonyColors(base, mode, Math.max(5, draftColors.length)));
    setActiveSwatchIdx(0);
  };

  const handleSpreadContrast = () => {
    setDraftColors((prev) =>
      prev.map((hex, i) => {
        const [h, s] = hexToHsv(hex);
        const vSpread = clamp(0.32 + (i / Math.max(1, prev.length - 1)) * 0.64, 0.28, 0.96);
        return hsvToHex(h, clamp(s, 0.22, 0.95), vSpread);
      }),
    );
  };

  const handleAddSwatch = () => {
    if (draftColors.length >= MAX_SWATCH_SLOTS) return;
    const base = draftColors[0] ?? '#4A90E2';
    const [h, s, v] = hexToHsv(base);
    const nextHex = hsvToHex(
      h + draftColors.length * 37,
      clamp(s + (draftColors.length % 2 === 0 ? -0.08 : 0.06), 0.28, 0.95),
      clamp(v + (draftColors.length % 3 === 0 ? -0.1 : 0.06), 0.42, 0.96),
    );
    setDraftColors((prev) => [...prev, nextHex]);
  };

  const handleRemoveSwatch = (idx: number) => {
    if (draftColors.length <= 2) return;
    setDraftColors((prev) => prev.filter((_, i) => i !== idx));
    setActiveSwatchIdx((prev) => (prev >= idx ? Math.max(0, prev - 1) : prev));
  };

  const handleCopyHex = async (idx: number, hex: string) => {
    try {
      await navigator.clipboard.writeText(hex);
    } catch {
      // Clipboard fallback ignored silently
    }
    setCopiedIdx(idx);
    window.setTimeout(() => {
      setCopiedIdx((prev) => (prev === idx ? null : prev));
    }, 1100);
  };

  const handleSaveCustom = () => {
    const name = customName.trim() || `Custom Grade ${palettes.filter((p) => p.isCustom).length + 1}`;
    const created: ColorPalettePreset = {
      id: `pal-${Date.now()}`,
      name,
      description:
        createTab === 'image' && uploadedPreviewUrl
          ? 'Custom palette sampled from uploaded image'
          : `Custom ${HARMONY_OPTIONS.find((h) => h.id === harmony)?.label.toLowerCase() ?? 'studio'} color grade`,
      swatches: draftColors,
      thumbnail: uploadedPreviewUrl ?? CINEMA_IMAGES.architecture,
      isCustom: true,
    };
    onCreatePalette(created);
    onSelect(created);
    resetBuilder();
    setView('grid');
  };

  const activeHarmonyLabel =
    HARMONY_OPTIONS.find((h) => h.id === harmony)?.label ?? 'Analogous';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6">
      {/* Matte dark backdrop */}
      <button
        type="button"
        aria-label="Close modal backdrop"
        onClick={() => {
          setView('grid');
          onClose();
        }}
        className="fixed inset-0 bg-black/75 backdrop-blur-[2px]"
      />

      {/* Modal card */}
      <div
        role="dialog"
        aria-modal="true"
        className="modal-enter relative z-10 flex max-h-[88vh] w-full max-w-[980px] flex-col overflow-hidden rounded-2xl border border-[#27272A] bg-[#141416] text-[#F4F4F5] shadow-2xl"
      >
        {/* Top bar matching reference screenshots */}
        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-[#27272A] px-6 py-3.5">
          <div className="flex min-w-0 items-center gap-3">
            {view === 'create' && (
              <button
                type="button"
                onClick={() => setView('grid')}
                aria-label="Back to color palettes"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#27272A] bg-[#1E1E22] text-[#A1A1AA] transition-colors hover:border-[#3F3F46] hover:text-white"
              >
                <ChevronLeft className="h-4 w-4" strokeWidth={2} />
              </button>
            )}
            <h2 className="truncate text-[17px] font-bold tracking-[-0.02em] text-white">
              {view === 'create' ? 'New palette' : 'Color palette'}
            </h2>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={handleHeaderReset}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-[#27272A] bg-[#1E1E22] px-4 py-1.5 text-[12px] font-semibold text-[#F4F4F5] transition-colors hover:border-[#3F3F46] hover:bg-[#27272A]"
            >
              <RotateCcw className="h-3 w-3" strokeWidth={1.85} />
              Reset all
            </button>
            <button
              type="button"
              onClick={() => {
                setView('grid');
                onClose();
              }}
              aria-label="Close modal"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-[#27272A] bg-[#1E1E22] text-[#A1A1AA] transition-colors hover:border-[#3F3F46] hover:bg-[#27272A] hover:text-white"
            >
              <X className="h-4 w-4" strokeWidth={1.85} />
            </button>
          </div>
        </div>

        {/* Body */}
        {view === 'grid' ? (
          /* ===================== 1. COLOR PALETTE GRID VIEW ===================== */
          <div className="studio-scrollbar min-h-0 flex-1 overflow-y-auto px-6 pb-6">
            {/* Sticky sub-header */}
            <div className="sticky top-0 z-20 -mx-6 mb-5 border-b border-[#27272A]/40 bg-[#141416]/95 px-6 pb-3.5 pt-5 backdrop-blur-sm">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h3 className="text-[16px] font-bold tracking-[-0.015em] text-white">
                    Set up color palette
                  </h3>
                  <p className="mt-0.5 text-[12px] text-[#71717A]">
                    Palette the color grade should follow
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={cycleSortMode}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-[12px] font-medium text-[#A1A1AA] transition-colors hover:bg-[#1E1E22] hover:text-white"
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
                    aria-label={searchOpen ? 'Close search' : 'Search color palettes'}
                    className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
                      searchOpen
                        ? 'bg-[#27272A] text-white'
                        : 'text-[#A1A1AA] hover:bg-[#1E1E22] hover:text-white'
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
                    placeholder="Search palettes (e.g. Kodak, Cyberpunk, Noir, Golden Hour)..."
                    autoFocus
                    className="w-full rounded-xl border border-[#27272A] bg-[#1A1A1D] py-2 pl-9 pr-4 text-[13px] text-[#F4F4F5] placeholder-[#71717A] focus:border-white/50 focus:outline-none"
                  />
                </div>
              )}
            </div>

            {/* 4-column landscape card grid matching reference image 1 */}
            <div className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-4">
              {/* + New palette card */}
              <div className="flex flex-col items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    resetBuilder();
                    setCreateTab('image');
                    setView('create');
                  }}
                  className="group flex aspect-[16/10] w-full items-center justify-center rounded-xl border border-[#27272A] bg-[#2A2A2E] transition-colors hover:border-[#52525B] hover:bg-[#323236]"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-full border border-[#52525B] bg-[#3A3A3F] text-[#E4E4E7] transition-transform duration-200 group-hover:scale-105 group-hover:text-white">
                    <Plus className="h-4 w-4" strokeWidth={2} />
                  </span>
                </button>
                <span className="text-center text-[13px] font-semibold text-white">
                  New palette
                </span>
              </div>

              {filteredPalettes.map((palette) => {
                const selected = selectedId === palette.id;
                const stripColors = buildExpandedSwatchStrip(palette.swatches, 12);

                return (
                  <div
                    key={palette.id}
                    className="group flex flex-col items-center gap-2"
                    title={palette.description}
                  >
                    <button
                      type="button"
                      onClick={() => onSelect(selected ? null : palette)}
                      className={`relative flex aspect-[16/10] w-full flex-col overflow-hidden rounded-xl bg-[#1A1A1D] transition-all ${
                        selected
                          ? 'ring-2 ring-[#DDF900] ring-offset-0'
                          : 'border border-[#27272A] hover:border-[#52525B]'
                      }`}
                    >
                      <div className="relative min-h-0 flex-1 overflow-hidden">
                        <img
                          src={palette.thumbnail}
                          alt={palette.name}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                          style={{filter: getPaletteGradeFilter(palette.id)}}
                        />

                        {/* Centered acid-lime checkmark badge on selected card */}
                        {selected && (
                          <div className="absolute inset-0 flex items-center justify-center bg-black/15">
                            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#DDF900] text-[#09090B] shadow-lg">
                              <Check className="h-4 w-4" strokeWidth={2.8} />
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Multi-block horizontal swatch strip along bottom edge */}
                      <div className="flex h-5 w-full shrink-0">
                        {stripColors.map((hex, i) => (
                          <span
                            key={`${palette.id}-strip-${i}`}
                            className="h-full flex-1"
                            style={{backgroundColor: hex}}
                          />
                        ))}
                      </div>
                    </button>

                    <span
                      className={`w-full truncate text-center text-[13px] transition-colors ${
                        selected
                          ? 'font-bold text-white'
                          : 'font-medium text-[#A1A1AA] group-hover:text-[#F4F4F5]'
                      }`}
                    >
                      {palette.name}
                    </span>
                  </div>
                );
              })}
            </div>

            {filteredPalettes.length === 0 && (
              <p className="py-12 text-center text-[13px] text-[#71717A]">
                No color palettes match “{searchQuery}”.
              </p>
            )}
          </div>
        ) : (
          /* ===================== 2. NEW PALETTE BUILDER (FROM IMAGE & COLOR WHEEL) ===================== */
          <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto md:grid-cols-[360px_1fr] md:overflow-hidden">
            {/* Left Column: Toggle Tabs + Upload / Color Wheel Card */}
            <div className="flex flex-col border-b border-[#27272A] p-5 md:border-b-0 md:border-r">
              {/* Toggle tabs: From image | Color wheel */}
              <div className="mb-4 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setCreateTab('image')}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[13px] font-semibold transition-colors ${
                    createTab === 'image'
                      ? 'bg-white text-[#09090B]'
                      : 'text-[#A1A1AA] hover:bg-[#1E1E22] hover:text-white'
                  }`}
                >
                  <ImagePlus className="h-4 w-4" strokeWidth={1.85} />
                  From image
                </button>
                <button
                  type="button"
                  onClick={() => setCreateTab('wheel')}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[13px] font-semibold transition-colors ${
                    createTab === 'wheel'
                      ? 'bg-white text-[#09090B]'
                      : 'text-[#A1A1AA] hover:bg-[#1E1E22] hover:text-white'
                  }`}
                >
                  <Palette className="h-4 w-4" strokeWidth={1.85} />
                  Color wheel
                </button>
              </div>

              {createTab === 'image' ? (
                /* From image dropzone */
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDraggingFile(true);
                  }}
                  onDragLeave={() => setIsDraggingFile(false)}
                  onDrop={handleDrop}
                  className={`group relative flex min-h-[340px] flex-1 cursor-pointer flex-col items-center justify-center overflow-hidden rounded-2xl border transition-colors ${
                    isDraggingFile
                      ? 'border-[#DDF900] bg-[#2D2D32]'
                      : 'border-[#333338] bg-[#2A2A2E] hover:border-[#52525B]'
                  }`}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleFileChange}
                    className="hidden"
                  />

                  {uploadedPreviewUrl ? (
                    <>
                      <img
                        src={uploadedPreviewUrl}
                        alt="Uploaded palette source"
                        className="h-full w-full object-cover"
                      />
                      <div className="absolute inset-0 flex items-center justify-center bg-black/0 transition-colors group-hover:bg-black/45">
                        <span className="rounded-full bg-[#141416]/90 px-4 py-2 text-[12px] font-semibold text-white opacity-0 transition-opacity group-hover:opacity-100">
                          Change image
                        </span>
                      </div>
                    </>
                  ) : (
                    <div className="flex flex-col items-center gap-3 text-center">
                      <span className="flex h-10 w-10 items-center justify-center rounded-full border border-[#52525B] bg-[#3A3A3F] text-[#E4E4E7] transition-transform duration-200 group-hover:scale-105 group-hover:text-white">
                        <Plus className="h-5 w-5" strokeWidth={1.85} />
                      </span>
                      <span className="text-[14px] font-semibold text-white">
                        Select image
                      </span>
                    </div>
                  )}
                </div>
              ) : (
                /* Color wheel panel matching reference image 3 */
                <div className="flex flex-1 flex-col justify-between gap-5">
                  <div className="flex min-h-[290px] flex-1 items-center justify-center rounded-2xl border border-[#333338] bg-[#2A2A2E] p-6">
                    <ColorWheelPicker
                      colors={draftColors}
                      activeIndex={activeSwatchIdx}
                      harmony={harmony}
                      onSelectIndex={setActiveSwatchIdx}
                      onUpdateFromWheel={handleUpdateFromWheel}
                    />
                  </div>

                  <div className="space-y-2.5">
                    <p className="text-[13px] text-[#A1A1AA]">
                      Color harmonies:{' '}
                      <span className="font-bold text-white">{activeHarmonyLabel}</span>
                    </p>
                    <div className="grid grid-cols-6 gap-2">
                      {HARMONY_OPTIONS.map((opt) => {
                        const isActive = harmony === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => handleApplyHarmony(opt.id)}
                            title={opt.label}
                            aria-label={opt.label}
                            className={`flex aspect-square items-center justify-center rounded-xl border transition-colors ${
                              isActive
                                ? 'border-white bg-[#323236] text-white'
                                : 'border-[#27272A] bg-[#1E1E22] text-[#71717A] hover:border-[#3F3F46] hover:text-[#D4D4D8]'
                            }`}
                          >
                            <HarmonyIcon type={opt.id} />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Right Column: Palette Swatch Grid + Name + Save */}
            <div className="flex min-h-0 flex-1 flex-col justify-between p-5">
              <div className="studio-scrollbar min-h-0 flex-1 overflow-y-auto pr-0.5">
                {/* Palette heading & actions */}
                <div className="mb-4 flex items-center justify-between gap-3">
                  <h3 className="text-[16px] font-bold tracking-[-0.015em] text-white">
                    Palette
                  </h3>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleRandomize}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#27272A] bg-[#1E1E22] px-3.5 py-1.5 text-[12px] font-semibold text-[#F4F4F5] transition-colors hover:border-[#3F3F46] hover:bg-[#27272A]"
                    >
                      <Shuffle className="h-3.5 w-3.5" strokeWidth={1.85} />
                      Random
                    </button>
                    <button
                      type="button"
                      onClick={handleSpreadContrast}
                      title="Spread contrast across palette"
                      aria-label="Spread contrast across palette"
                      className="flex h-8 w-8 items-center justify-center rounded-full border border-[#27272A] bg-[#1E1E22] text-[#A1A1AA] transition-colors hover:border-[#3F3F46] hover:bg-[#27272A] hover:text-white"
                    >
                      <Maximize2 className="h-3.5 w-3.5" strokeWidth={1.85} />
                    </button>
                  </div>
                </div>

                {/* 4-column swatch tile grid (12 slots total) */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {Array.from({length: MAX_SWATCH_SLOTS}).map((_, idx) => {
                    const hex = draftColors[idx];
                    if (!hex) {
                      return (
                        <button
                          key={`empty-${idx}`}
                          type="button"
                          onClick={handleAddSwatch}
                          aria-label="Add color swatch"
                          className="flex aspect-square items-center justify-center rounded-xl border border-transparent bg-[#2A2A2E] text-[#71717A] transition-colors hover:border-[#52525B] hover:bg-[#323236] hover:text-white"
                        >
                          <Plus className="h-4 w-4" strokeWidth={1.85} />
                        </button>
                      );
                    }

                    const textColor = getContrastText(hex);
                    const isMain = idx === activeSwatchIdx;
                    const isCopied = copiedIdx === idx;

                    return (
                      <div
                        key={`swatch-${idx}`}
                        onClick={() => setActiveSwatchIdx(idx)}
                        className={`group relative flex aspect-square cursor-pointer flex-col justify-between rounded-xl p-3 transition-transform ${
                          isMain ? 'ring-2 ring-white ring-offset-0' : 'hover:scale-[1.01]'
                        }`}
                        style={{backgroundColor: hex, color: textColor}}
                      >
                        <div className="flex items-start justify-between">
                          {isMain ? (
                            <span className="text-[11px] font-bold tracking-wide">
                              Main
                            </span>
                          ) : (
                            <span />
                          )}

                          <div className="flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                            <label
                              onClick={(e) => e.stopPropagation()}
                              title="Pick custom color"
                              className="flex h-5 w-5 cursor-pointer items-center justify-center rounded-full bg-black/25 text-white hover:bg-black/45"
                            >
                              <input
                                type="color"
                                value={hex}
                                onChange={(e) =>
                                  handleUpdateFromWheel(idx, e.target.value.toUpperCase())
                                }
                                className="sr-only"
                              />
                              <Palette className="h-2.5 w-2.5" strokeWidth={2} />
                            </label>
                            {draftColors.length > 2 && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleRemoveSwatch(idx);
                                }}
                                aria-label={`Remove ${hex}`}
                                className="flex h-5 w-5 items-center justify-center rounded-full bg-black/25 text-white hover:bg-black/45"
                              >
                                <X className="h-3 w-3" strokeWidth={2.2} />
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-1">
                          <span className="font-mono text-[11px] font-semibold uppercase tracking-tight">
                            {hex}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleCopyHex(idx, hex);
                            }}
                            aria-label={`Copy ${hex}`}
                            className="flex h-6 w-6 items-center justify-center rounded-md opacity-75 transition-opacity hover:bg-black/15 hover:opacity-100"
                          >
                            {isCopied ? (
                              <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                            ) : (
                              <Copy className="h-3.5 w-3.5" strokeWidth={1.85} />
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Bottom bar: Enter palette name + acid-lime Save palette button */}
              <div className="mt-5 flex flex-col gap-3 border-t border-[#27272A]/70 pt-4 sm:flex-row sm:items-center sm:justify-between">
                <input
                  type="text"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSaveCustom();
                  }}
                  placeholder="Enter palette name"
                  className="w-full rounded-xl border border-[#27272A] bg-[#222226] px-4 py-2.5 text-[13px] text-[#F4F4F5] placeholder-[#71717A] focus:border-white/50 focus:outline-none sm:max-w-[300px]"
                />
                <button
                  type="button"
                  onClick={handleSaveCustom}
                  className="shrink-0 whitespace-nowrap rounded-xl bg-[#DDF900] px-5 py-2.5 text-[13px] font-bold text-[#09090B] transition-colors hover:bg-[#CBE600]"
                >
                  Save palette
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
