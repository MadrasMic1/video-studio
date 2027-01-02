import React, {useRef, useState} from 'react';

interface ScrubNumberProps {
  value: number;
  min?: number;
  max?: number;
  step?: number;
  precision?: number;
  suffix?: string;
  onChange: (val: number) => void;
  onDragStart?: () => void;
  onDragEnd?: () => void;
  onReset?: () => void;
  className?: string;
  label?: string;
}

export function ScrubNumber({
  value,
  min = -99999,
  max = 99999,
  step = 1,
  precision = 1,
  suffix = '',
  onChange,
  onDragStart,
  onDragEnd,
  onReset,
  className = '',
  label,
}: ScrubNumberProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const dragRef = useRef<{startX: number; startVal: number; moved: boolean} | null>(null);

  const clamp = (n: number) => Math.max(min, Math.min(max, Number(n.toFixed(precision))));

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (editing || e.button !== 0) return;
    dragRef.current = {startX: e.clientX, startVal: value, moved: false};
    e.currentTarget.setPointerCapture(e.pointerId);
    onDragStart?.();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const dx = e.clientX - d.startX;
    if (Math.abs(dx) > 2) d.moved = true;
    if (d.moved) {
      const fine = e.shiftKey ? 0.2 : 1;
      const next = clamp(d.startVal + dx * step * fine);
      onChange(next);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragRef.current = null;
    if (d && !d.moved) {
      setDraft(String(Number(value.toFixed(precision))));
      setEditing(true);
    } else if (d?.moved) {
      onDragEnd?.();
    }
  };

  const commitDraft = () => {
    const parsed = parseFloat(draft);
    if (Number.isFinite(parsed)) {
      onDragStart?.();
      onChange(clamp(parsed));
      onDragEnd?.();
    }
    setEditing(false);
  };

  return (
    <div
      className={`flex h-[22px] items-center rounded-[2px] border border-[#0E0E10] bg-[#1B1B1F] px-1.5 text-[11px] tabular-nums text-[#C8C8CC] hover:border-[#4A4A55] ${className}`}
      onDoubleClick={(e) => {
        if (onReset) {
          e.stopPropagation();
          onDragStart?.();
          onReset();
          onDragEnd?.();
        }
      }}
      title="Drag horizontally to scrub, click to type, double-click to reset"
    >
      {label && <span className="mr-1 select-none text-[10px] text-[#85858C]">{label}</span>}
      {editing ? (
        <input
          type="text"
          autoFocus
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commitDraft}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commitDraft();
            if (e.key === 'Escape') setEditing(false);
          }}
          className="w-full min-w-0 bg-transparent text-right text-[11px] text-white outline-none"
        />
      ) : (
        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          className="flex w-full min-w-0 cursor-ew-resize select-none items-center justify-end"
        >
          <span>{precision === 0 ? Math.round(value) : value.toFixed(precision)}</span>
          {suffix && <span className="ml-0.5 text-[10px] text-[#85858C]">{suffix}</span>}
        </div>
      )}
    </div>
  );
}
