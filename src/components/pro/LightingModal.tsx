import {
  Check,
  ChevronLeft,
  Image as ImageIcon,
  Plus,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import {
  PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {CINEMA_IMAGES} from '../../data/cinemaPresets';
import {LightingPreset} from '../../types/studio';

interface LightingModalProps {
  isOpen: boolean;
  presets: LightingPreset[];
  selectedId: string;
  onSelect: (preset: LightingPreset) => void;
  onCreatePreset: (preset: LightingPreset) => void;
  onClose: () => void;
  onResetAll: () => void;
}

type ModalView = 'grid' | 'create';
type QuickDirection = 'Top' | 'Front' | 'Right' | 'Left' | 'Back' | 'Bottom';

interface StudioLightNode {
  id: string;
  name: string;
  color: string;
  brightness: number; // 0-100
  diffuse: number; // 0-100
  yaw: number; // degrees: 0 = Front, 90 = Right, -90 = Left, 180 = Back
  pitch: number; // degrees: 0 = Equator, +80 = Top, -80 = Bottom
  quick?: QuickDirection | null;
}

const QUICK_DIRECTIONS: {id: QuickDirection; yaw: number; pitch: number}[] = [
  {id: 'Top', yaw: 0, pitch: 76},
  {id: 'Front', yaw: 0, pitch: 0},
  {id: 'Right', yaw: 78, pitch: 0},
  {id: 'Left', yaw: -78, pitch: 0},
  {id: 'Back', yaw: 180, pitch: 0},
  {id: 'Bottom', yaw: 0, pitch: -76},
];

const DEFAULT_LIGHT: StudioLightNode = {
  id: 'light-1',
  name: 'Light 1',
  color: '#FFFFFF',
  brightness: 50,
  diffuse: 50,
  yaw: 0,
  pitch: 0,
  quick: 'Front',
};

const MAX_LIGHTS = 4;
const SPHERE_RADIUS = 114;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(255,255,255,${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16) || 255;
  const g = parseInt(clean.slice(2, 4), 16) || 255;
  const b = parseInt(clean.slice(4, 6), 16) || 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** Project spherical coordinates (yaw, pitch in degrees) to 3D Cartesian & 2D stage coords */
function projectSpherePoint(yawDeg: number, pitchDeg: number, radius = SPHERE_RADIUS) {
  const yaw = (yawDeg * Math.PI) / 180;
  const pitch = (pitchDeg * Math.PI) / 180;
  const cosPitch = Math.cos(pitch);
  const x3 = radius * cosPitch * Math.sin(yaw);
  const y3 = -radius * Math.sin(pitch);
  const z3 = radius * cosPitch * Math.cos(yaw); // +radius is Front, -radius is Back
  const persp = 1 + z3 / (radius * 7.5);
  return {
    x: x3 * persp,
    y: y3 * persp,
    z: z3,
    isBehind: z3 < -radius * 0.25,
  };
}

function detectQuickDirection(yaw: number, pitch: number): QuickDirection | null {
  for (const dir of QUICK_DIRECTIONS) {
    const dy = Math.abs((((yaw - dir.yaw) % 360) + 540) % 360 - 180);
    const dp = Math.abs(pitch - dir.pitch);
    if (dir.id === 'Top' || dir.id === 'Bottom') {
      if (dp < 16) return dir.id;
    } else if (dy < 16 && dp < 16) {
      return dir.id;
    }
  }
  return null;
}

/* ---------- Sleek Inline Filled Slider Control matching reference ---------- */

interface InlineSliderProps {
  label: string;
  value: number;
  onChange: (next: number) => void;
}

function InlineSliderBar({label, value, onChange}: InlineSliderProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  const updateFromClientX = useCallback(
    (clientX: number) => {
      const rect = trackRef.current?.getBoundingClientRect();
      if (!rect) return;
      const pct = clamp(Math.round(((clientX - rect.left) / rect.width) * 100), 0, 100);
      onChange(pct);
    },
    [onChange],
  );

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingRef.current = true;
    updateFromClientX(e.clientX);
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    updateFromClientX(e.clientX);
  };

  const handlePointerUp = () => {
    draggingRef.current = false;
  };

  return (
    <div
      ref={trackRef}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowUp') onChange(clamp(value + 2, 0, 100));
        if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') onChange(clamp(value - 2, 0, 100));
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className="relative flex h-10 w-full cursor-ew-resize select-none touch-none items-center justify-between overflow-hidden rounded-lg bg-[#2E2E32] px-3"
    >
      {/* Filled bar background */}
      <div
        className="pointer-events-none absolute inset-y-0 left-0 bg-[#525258]"
        style={{width: `${value}%`}}
      />

      {/* Crisp white vertical thumb bar at current percentage */}
      <span
        className="pointer-events-none absolute top-1/2 z-10 h-5 w-[3px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow"
        style={{left: `${clamp(value, 3, 97)}%`}}
      />

      <span className="relative z-10 text-[12px] font-medium text-[#A1A1AA]">
        {label}
      </span>
      <span className="relative z-10 font-mono text-[12px] font-bold tabular-nums text-white">
        {value}%
      </span>
    </div>
  );
}

/* ---------- Interactive 3D Wireframe Lighting Stage ---------- */

interface LightSphereStageProps {
  lights: StudioLightNode[];
  activeLightId: string;
  onSelectLight: (id: string) => void;
  onMoveLight: (id: string, yaw: number, pitch: number) => void;
}

function LightSphereStage({
  lights,
  activeLightId,
  onSelectLight,
  onMoveLight,
}: LightSphereStageProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const draggingIdRef = useRef<string | null>(null);

  const stageSize = 280;
  const center = stageSize / 2;

  const updateLightFromPointer = useCallback(
    (id: string, clientX: number, clientY: number) => {
      const rect = stageRef.current?.getBoundingClientRect();
      if (!rect) return;
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = (clientX - cx) / SPHERE_RADIUS;
      const dy = (clientY - cy) / SPHERE_RADIUS;
      const clampedDist = Math.min(1, Math.sqrt(dx * dx + dy * dy));
      const normX = Math.sqrt(dx * dx + dy * dy) > 1 ? dx / Math.sqrt(dx * dx + dy * dy) : dx;
      const normY = Math.sqrt(dx * dx + dy * dy) > 1 ? dy / Math.sqrt(dx * dx + dy * dy) : dy;
      const pitch = Math.round(clamp(-Math.asin(clamp(normY, -0.97, 0.97)) * (180 / Math.PI), -80, 80));
      const cosPitch = Math.max(0.18, Math.cos((pitch * Math.PI) / 180));
      const yaw = Math.round(clamp(Math.asin(clamp(normX / cosPitch, -1, 1)) * (180 / Math.PI), -88, 88));
      // Keep smooth behavior even when dragging on outer rim
      void clampedDist;
      onMoveLight(id, yaw, pitch);
    },
    [onMoveLight],
  );

  const handleStagePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingIdRef.current = activeLightId;
    updateLightFromPointer(activeLightId, e.clientX, e.clientY);
  };

  const handleStagePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!draggingIdRef.current) return;
    updateLightFromPointer(draggingIdRef.current, e.clientX, e.clientY);
  };

  const handleStagePointerUp = () => {
    draggingIdRef.current = null;
  };

  // Compute live radial light gradients hitting the 3D subject slate
  const slateLightingLayers = useMemo(() => {
    const frontLayers: string[] = [];
    const backHalos: string[] = [];
    for (const light of lights) {
      const p = projectSpherePoint(light.yaw, light.pitch, 100);
      const posX = clamp(50 + p.x * 0.55, 0, 100);
      const posY = clamp(50 + p.y * 0.55, 0, 100);
      const intensity = clamp(light.brightness / 100, 0.08, 1);
      const spread = 24 + (light.diffuse / 100) * 62;

      if (p.isBehind) {
        backHalos.push(
          `radial-gradient(circle at ${posX}% ${posY}%, ${hexToRgba(light.color, intensity * 0.65)} 0%, transparent ${Math.min(95, spread + 15)}%)`,
        );
      } else {
        frontLayers.push(
          `radial-gradient(circle at ${posX}% ${posY}%, ${hexToRgba(light.color, intensity * 0.68)} 0%, ${hexToRgba(light.color, intensity * 0.2)} ${spread * 0.5}%, transparent ${spread}%)`,
        );
      }
    }
    return {frontLayers, backHalos};
  }, [lights]);

  const projectedNodes = lights.map((light) => ({
    light,
    pos: projectSpherePoint(light.yaw, light.pitch),
  }));

  return (
    <div
      ref={stageRef}
      onPointerDown={handleStagePointerDown}
      onPointerMove={handleStagePointerMove}
      onPointerUp={handleStagePointerUp}
      onPointerCancel={handleStagePointerUp}
      className="relative mx-auto flex select-none touch-none items-center justify-center cursor-grab active:cursor-grabbing"
      style={{width: stageSize, height: stageSize}}
    >
      {/* Backlight glow halo behind the 3D subject card */}
      {slateLightingLayers.backHalos.length > 0 && (
        <div
          className="pointer-events-none absolute inset-4 rounded-full blur-xl transition-all duration-100"
          style={{backgroundImage: slateLightingLayers.backHalos.join(', ')}}
        />
      )}

      {/* Wireframe 3D sphere SVG */}
      <svg
        viewBox={`0 0 ${stageSize} ${stageSize}`}
        className="pointer-events-none absolute inset-0 h-full w-full"
        fill="none"
      >
        {/* Outer sphere silhouette */}
        <circle
          cx={center}
          cy={center}
          r={SPHERE_RADIUS}
          stroke="rgba(255,255,255,0.16)"
          strokeWidth="1"
        />

        {/* Latitude ellipses */}
        {[-0.72, -0.38, 0, 0.38, 0.72].map((f) => {
          const yOffset = f * SPHERE_RADIUS;
          const rx = Math.sqrt(Math.max(0, 1 - f * f)) * SPHERE_RADIUS;
          const ry = rx * 0.14;
          return (
            <ellipse
              key={`lat-${f}`}
              cx={center}
              cy={center + yOffset}
              rx={rx}
              ry={ry}
              stroke={f === 0 ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.08)'}
              strokeWidth={f === 0 ? '1.15' : '0.8'}
            />
          );
        })}

        {/* Longitude ellipses */}
        {[0.28, 0.58, 0.84].map((f) => (
          <ellipse
            key={`lon-${f}`}
            cx={center}
            cy={center}
            rx={SPHERE_RADIUS * f}
            ry={SPHERE_RADIUS}
            stroke="rgba(255,255,255,0.08)"
            strokeWidth="0.8"
          />
        ))}

        {/* Horizontal gimbal ring ribbon */}
        <ellipse
          cx={center}
          cy={center}
          rx={SPHERE_RADIUS + 1}
          ry={14}
          stroke="rgba(255,255,255,0.18)"
          strokeWidth="5.5"
        />

        {/* Vertical prime meridian gimbal ribbon */}
        <ellipse
          cx={center}
          cy={center}
          rx={12}
          ry={SPHERE_RADIUS + 1}
          stroke="rgba(255,255,255,0.18)"
          strokeWidth="5.5"
        />
      </svg>

      {/* Nodes behind the slate */}
      {projectedNodes
        .filter((n) => n.pos.isBehind)
        .map(({light, pos}) => {
          const isActive = light.id === activeLightId;
          return (
            <button
              key={light.id}
              type="button"
              aria-label={`Select ${light.name}`}
              onPointerDown={(e) => {
                e.stopPropagation();
                onSelectLight(light.id);
                draggingIdRef.current = light.id;
                stageRef.current?.setPointerCapture(e.pointerId);
              }}
              className="absolute z-10 -translate-x-1/2 -translate-y-1/2 rounded-full transition-opacity"
              style={{
                left: center + pos.x,
                top: center + pos.y,
                width: isActive ? 26 : 20,
                height: isActive ? 26 : 20,
                backgroundColor: light.color,
                opacity: 0.6,
                border: isActive ? '2.5px solid #DDF900' : '2px solid rgba(255,255,255,0.75)',
                boxShadow: isActive ? `0 0 18px ${hexToRgba(light.color, 0.7)}` : undefined,
              }}
            />
          );
        })}

      {/* Center 3D Subject Slate Block with live directional light shading */}
      <div
        className="pointer-events-none relative z-20 flex h-[96px] w-[124px] items-center justify-center rounded-2xl border border-white/10 shadow-[0_18px_40px_rgba(0,0,0,0.65)]"
        style={{
          transform: 'perspective(500px) rotateY(-12deg) rotateX(4deg)',
          background: '#39393E',
          boxShadow:
            '8px 10px 0px rgba(34,34,38,0.85), 0 22px 45px rgba(0,0,0,0.7)',
        }}
      >
        {/* Dynamic multi-light radial illumination overlay */}
        <div
          className="absolute inset-0 rounded-2xl"
          style={{
            backgroundImage: slateLightingLayers.frontLayers.join(', '),
          }}
        />
        {/* Subtle engraved photo frame icon */}
        <ImageIcon
          className="relative z-10 h-6 w-6 text-white/30"
          strokeWidth={1.6}
        />
      </div>

      {/* Nodes in front of the slate */}
      {projectedNodes
        .filter((n) => !n.pos.isBehind)
        .map(({light, pos}) => {
          const isActive = light.id === activeLightId;
          return (
            <button
              key={light.id}
              type="button"
              aria-label={`Select ${light.name}`}
              onPointerDown={(e) => {
                e.stopPropagation();
                onSelectLight(light.id);
                draggingIdRef.current = light.id;
                stageRef.current?.setPointerCapture(e.pointerId);
              }}
              className="absolute z-30 -translate-x-1/2 -translate-y-1/2 rounded-full transition-shadow"
              style={{
                left: center + pos.x,
                top: center + pos.y,
                width: isActive ? 30 : 22,
                height: isActive ? 30 : 22,
                background: `radial-gradient(circle at 38% 35%, #FFFFFF 0%, ${light.color} 68%)`,
                border: isActive ? '2.5px solid #DDF900' : '2px solid rgba(255,255,255,0.9)',
                boxShadow: isActive
                  ? `0 0 0 2px rgba(9,9,11,0.55), 0 0 22px ${hexToRgba(light.color, 0.85)}`
                  : `0 0 12px ${hexToRgba(light.color, 0.55)}`,
              }}
            />
          );
        })}
    </div>
  );
}

/* ---------- Main LightingModal Component ---------- */

export function LightingModal({
  isOpen,
  presets,
  selectedId,
  onSelect,
  onCreatePreset,
  onClose,
  onResetAll,
}: LightingModalProps) {
  const [view, setView] = useState<ModalView>('grid');
  const [query, setQuery] = useState('');

  // 3D Lighting Rig Builder state
  const [lights, setLights] = useState<StudioLightNode[]>([DEFAULT_LIGHT]);
  const [activeLightId, setActiveLightId] = useState<string>(DEFAULT_LIGHT.id);
  const [isNamingPreset, setIsNamingPreset] = useState(false);
  const [presetName, setPresetName] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isNamingPreset) {
          setIsNamingPreset(false);
        } else if (view === 'create') {
          setView('grid');
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, view, isNamingPreset, onClose]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return presets;
    return presets.filter(
      (p) => p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q),
    );
  }, [presets, query]);

  if (!isOpen) return null;

  const activeLight = lights.find((l) => l.id === activeLightId) ?? lights[0] ?? DEFAULT_LIGHT;

  const resetRig = () => {
    setLights([DEFAULT_LIGHT]);
    setActiveLightId(DEFAULT_LIGHT.id);
    setPresetName('');
    setIsNamingPreset(false);
  };

  const handleHeaderReset = () => {
    if (view === 'create') {
      resetRig();
    } else {
      setQuery('');
      onResetAll();
    }
  };

  const updateActiveLight = (patch: Partial<StudioLightNode>) => {
    setLights((prev) =>
      prev.map((l) => (l.id === activeLight.id ? {...l, ...patch} : l)),
    );
  };

  const handleMoveLight = (id: string, yaw: number, pitch: number) => {
    setLights((prev) =>
      prev.map((l) =>
        l.id === id
          ? {...l, yaw, pitch, quick: detectQuickDirection(yaw, pitch)}
          : l,
      ),
    );
  };

  const handleQuickSelect = (dir: QuickDirection) => {
    const target = QUICK_DIRECTIONS.find((d) => d.id === dir);
    if (!target) return;
    updateActiveLight({yaw: target.yaw, pitch: target.pitch, quick: dir});
  };

  const handleAddLight = () => {
    if (lights.length >= MAX_LIGHTS) return;
    const nextNum = lights.length + 1;
    const fallbackDirs: QuickDirection[] = ['Right', 'Left', 'Back', 'Top'];
    const dirName = fallbackDirs[(nextNum - 2) % fallbackDirs.length];
    const dir = QUICK_DIRECTIONS.find((d) => d.id === dirName) ?? QUICK_DIRECTIONS[0];
    const newLight: StudioLightNode = {
      id: `light-${Date.now()}`,
      name: `Light ${nextNum}`,
      color: '#FFFFFF',
      brightness: 50,
      diffuse: 50,
      yaw: dir.yaw,
      pitch: dir.pitch,
      quick: dirName,
    };
    setLights((prev) => [...prev, newLight]);
    setActiveLightId(newLight.id);
  };

  const handleRemoveLight = (id: string) => {
    if (lights.length <= 1) return;
    const remaining = lights.filter((l) => l.id !== id);
    setLights(remaining);
    if (activeLightId === id) {
      setActiveLightId(remaining[0].id);
    }
  };

  const buildRigPreset = (customTitle?: string): LightingPreset => {
    const summary = lights
      .map(
        (l) =>
          `${l.name} (${l.quick ?? 'Custom'}, ${l.brightness}% bright, ${l.diffuse}% diffuse, ${l.color})`,
      )
      .join(' · ');
    const autoName =
      lights.length === 1
        ? `${activeLight.quick ?? 'Custom'} ${activeLight.brightness}%`
        : `${lights.length}-Point Rig`;

    return {
      id: `light-${Date.now()}`,
      name: customTitle?.trim() || autoName,
      description: summary,
      thumbnail: CINEMA_IMAGES.goldenWindow,
      isCustom: true,
    };
  };

  const handleApply = () => {
    const created = buildRigPreset();
    onCreatePreset(created);
    onSelect(created);
    setView('grid');
    onClose();
  };

  const handleConfirmSavePreset = () => {
    const created = buildRigPreset(
      presetName.trim() || `Custom Rig ${presets.filter((p) => p.isCustom).length + 1}`,
    );
    onCreatePreset(created);
    onSelect(created);
    resetRig();
    setView('grid');
  };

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

      {/* Modal shell */}
      <div
        role="dialog"
        aria-modal="true"
        className="modal-enter relative z-10 flex max-h-[88vh] w-full max-w-[960px] flex-col overflow-hidden rounded-2xl border border-[#27272A] bg-[#18181B] text-[#F4F4F5] shadow-2xl"
      >
        {/* Top bar */}
        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-[#27272A] bg-[#141416] px-6 py-3.5">
          <div className="flex min-w-0 items-center gap-3">
            {view === 'create' && (
              <button
                type="button"
                onClick={() => {
                  setIsNamingPreset(false);
                  setView('grid');
                }}
                aria-label="Back to lighting presets"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#27272A] bg-[#1E1E22] text-[#A1A1AA] transition-colors hover:border-[#3F3F46] hover:text-white"
              >
                <ChevronLeft className="h-4 w-4" strokeWidth={2} />
              </button>
            )}
            <div className="min-w-0">
              <h2 className="truncate text-[17px] font-bold tracking-[-0.02em] text-white">
                {view === 'create' ? 'New lighting preset' : 'Set up lighting'}
              </h2>
              {view === 'grid' && (
                <p className="mt-0.5 truncate text-[12px] text-[#71717A]">
                  Pick a scheme or place your own lights
                </p>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={handleHeaderReset}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-[#27272A] bg-[#222226] px-4 py-1.5 text-[12px] font-semibold text-[#F4F4F5] transition-colors hover:border-[#3F3F46] hover:bg-[#2A2A2E]"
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
              className="flex h-8 w-8 items-center justify-center rounded-full border border-[#27272A] bg-[#222226] text-[#A1A1AA] transition-colors hover:border-[#3F3F46] hover:bg-[#2A2A2E] hover:text-white"
            >
              <X className="h-4 w-4" strokeWidth={1.85} />
            </button>
          </div>
        </div>

        {/* Body */}
        {view === 'grid' ? (
          /* ===================== 1. LIGHTING PRESETS GRID ===================== */
          <div className="studio-scrollbar min-h-0 flex-1 space-y-5 overflow-y-auto bg-[#141416] p-6">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#71717A]"
                strokeWidth={1.75}
              />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search lighting schemes..."
                className="w-full rounded-xl border border-[#27272A] bg-[#1A1A1D] py-2.5 pl-10 pr-4 text-[13px] text-[#F4F4F5] placeholder-[#71717A] focus:border-white/50 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
              {/* + New lighting preset card */}
              <button
                type="button"
                onClick={() => {
                  resetRig();
                  setView('create');
                }}
                className="flex aspect-[16/10] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[#3F3F46] bg-[#1A1A1D] p-4 text-center transition-colors hover:border-white hover:bg-[#222226]"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-full border border-[#3F3F46] bg-[#121214] text-[#F4F4F5]">
                  <Plus className="h-4 w-4" strokeWidth={1.75} />
                </span>
                <span className="text-[12px] font-semibold text-[#F4F4F5]">
                  New lighting preset
                </span>
              </button>

              {filtered.map((preset) => {
                const selected = selectedId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onSelect(preset)}
                    className={`group relative aspect-[16/10] overflow-hidden rounded-xl bg-[#1A1A1D] text-left transition-colors ${
                      selected
                        ? 'border-[1.5px] border-white'
                        : 'border border-[#27272A] hover:border-[#52525B]'
                    }`}
                  >
                    <img
                      src={preset.thumbnail}
                      alt={preset.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />
                    <div className="absolute inset-x-0 bottom-0 p-3">
                      <p className="text-[13px] font-semibold text-white">{preset.name}</p>
                      <p className="mt-0.5 line-clamp-1 text-[11px] text-[#A1A1AA]">
                        {preset.description}
                      </p>
                    </div>
                    {selected && (
                      <span className="absolute right-2.5 top-2.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#DDF900] text-[#09090B]">
                        <Check className="h-3 w-3" strokeWidth={2.5} />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          /* ===================== 2. 3D NEW LIGHTING PRESET STAGE ===================== */
          <div className="relative flex min-h-[500px] flex-1 flex-col justify-between overflow-hidden bg-[#222225] p-6">
            {/* Subtle perspective studio floor grid background */}
            <svg
              className="pointer-events-none absolute inset-x-0 bottom-0 h-[55%] w-full opacity-25"
              viewBox="0 0 1000 300"
              preserveAspectRatio="none"
              fill="none"
            >
              {/* Horizontal depth lines */}
              {[30, 68, 118, 180, 255].map((y) => (
                <line key={`h-${y}`} x1="0" y1={y} x2="1000" y2={y} stroke="#52525B" strokeWidth="1" />
              ))}
              {/* Perspective converging lines */}
              {[-300, -100, 100, 240, 380, 500, 620, 760, 900, 1100, 1300].map((xBottom, i) => (
                <line
                  key={`v-${i}`}
                  x1={500 + (xBottom - 500) * 0.42}
                  y1="0"
                  x2={xBottom}
                  y2="300"
                  stroke="#52525B"
                  strokeWidth="1"
                />
              ))}
              {/* Soft fade mask into studio wall */}
              <defs>
                <linearGradient id="stageFloorFade" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#222225" stopOpacity="1" />
                  <stop offset="55%" stopColor="#222225" stopOpacity="0.15" />
                  <stop offset="100%" stopColor="#222225" stopOpacity="0.85" />
                </linearGradient>
              </defs>
              <rect x="0" y="0" width="1000" height="300" fill="url(#stageFloorFade)" />
            </svg>

            {/* Top-center light switcher tabs: Light 1  + Add Light */}
            <div className="relative z-10 flex flex-wrap items-center justify-center gap-2">
              {lights.map((light) => {
                const isActive = light.id === activeLight.id;
                return (
                  <div key={light.id} className="group relative flex items-center">
                    <button
                      type="button"
                      onClick={() => setActiveLightId(light.id)}
                      className={`rounded-full px-4 py-1.5 text-[13px] transition-colors ${
                        isActive
                          ? 'bg-[#3C3C42] font-bold text-white'
                          : 'bg-transparent font-medium text-[#8A8A93] hover:bg-[#2E2E33] hover:text-white'
                      } ${lights.length > 1 ? 'pr-7' : ''}`}
                    >
                      {light.name}
                    </button>
                    {lights.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveLight(light.id)}
                        aria-label={`Remove ${light.name}`}
                        className="absolute right-2 flex h-4 w-4 items-center justify-center rounded-full text-[#71717A] opacity-70 hover:bg-black/30 hover:text-white hover:opacity-100"
                      >
                        <X className="h-3 w-3" strokeWidth={2} />
                      </button>
                    )}
                  </div>
                );
              })}

              {lights.length < MAX_LIGHTS && (
                <button
                  type="button"
                  onClick={handleAddLight}
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-medium text-[#8A8A93] transition-colors hover:bg-[#2E2E33] hover:text-white"
                >
                  <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                  Add Light
                </button>
              )}
            </div>

            {/* Center 3-column Stage Layout: Left Controls | 3D Sphere | Right Quick Select */}
            <div className="relative z-10 my-auto grid grid-cols-1 items-center gap-8 py-6 md:grid-cols-[220px_1fr_216px]">
              {/* Left Light Controls */}
              <div className="space-y-2.5">
                <p className="mb-2 text-[12px] font-medium text-[#8A8A93]">
                  {activeLight.name}
                </p>

                {/* Color row */}
                <label className="flex h-10 w-full cursor-pointer items-center justify-between rounded-lg bg-[#2E2E32] px-3 transition-colors hover:bg-[#35353A]">
                  <span className="text-[12px] font-medium text-[#A1A1AA]">Color</span>
                  <span className="flex items-center gap-2">
                    <span
                      className="h-5 w-5 rounded-full border border-white/25"
                      style={{backgroundColor: activeLight.color}}
                    />
                    <span className="font-mono text-[12px] font-bold uppercase text-white">
                      {activeLight.color}
                    </span>
                  </span>
                  <input
                    type="color"
                    value={activeLight.color}
                    onChange={(e) =>
                      updateActiveLight({color: e.target.value.toUpperCase()})
                    }
                    className="sr-only"
                  />
                </label>

                {/* Brightness bar slider */}
                <InlineSliderBar
                  label="Brightness"
                  value={activeLight.brightness}
                  onChange={(brightness) => updateActiveLight({brightness})}
                />

                {/* Diffuse bar slider */}
                <InlineSliderBar
                  label="Diffuse"
                  value={activeLight.diffuse}
                  onChange={(diffuse) => updateActiveLight({diffuse})}
                />
              </div>

              {/* Center Interactive 3D Sphere Stage */}
              <div className="flex items-center justify-center">
                <LightSphereStage
                  lights={lights}
                  activeLightId={activeLight.id}
                  onSelectLight={setActiveLightId}
                  onMoveLight={handleMoveLight}
                />
              </div>

              {/* Right Quick Select Grid */}
              <div className="space-y-2.5">
                <p className="mb-2 text-[12px] font-medium text-[#8A8A93]">
                  Quick select
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {QUICK_DIRECTIONS.map((dir) => {
                    const isSelected = activeLight.quick === dir.id;
                    return (
                      <button
                        key={dir.id}
                        type="button"
                        onClick={() => handleQuickSelect(dir.id)}
                        className={`flex h-10 items-center justify-center rounded-lg bg-[#3A3A3F] text-[13px] font-semibold text-white transition-all hover:bg-[#44444A] ${
                          isSelected ? 'ring-[1.5px] ring-white' : ''
                        }`}
                      >
                        {dir.id}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Bottom-center Apply / Save as preset actions */}
            <div className="relative z-10 flex flex-col items-center gap-3">
              {isNamingPreset && (
                <div className="flex w-full max-w-[380px] items-center gap-2 rounded-xl border border-[#3F3F46] bg-[#18181B] p-1.5 shadow-xl">
                  <input
                    type="text"
                    value={presetName}
                    onChange={(e) => setPresetName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleConfirmSavePreset();
                    }}
                    placeholder="Preset name (e.g. Hard Rim Key)"
                    autoFocus
                    className="min-w-0 flex-1 bg-transparent px-3 py-1.5 text-[13px] text-white placeholder-[#71717A] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleConfirmSavePreset}
                    className="shrink-0 rounded-lg bg-[#DDF900] px-3.5 py-1.5 text-[12px] font-bold text-[#09090B] hover:bg-[#CBE600]"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsNamingPreset(false)}
                    aria-label="Cancel naming"
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#71717A] hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              <div className="flex items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={handleApply}
                  className="rounded-lg bg-[#DDF900] px-5 py-2 text-[13px] font-bold text-[#09090B] transition-colors hover:bg-[#CBE600]"
                >
                  Apply
                </button>
                <button
                  type="button"
                  onClick={() => setIsNamingPreset(true)}
                  className="rounded-lg bg-white px-5 py-2 text-[13px] font-bold text-[#09090B] transition-colors hover:bg-[#E4E4E7]"
                >
                  Save as preset
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
