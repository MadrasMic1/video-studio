import React, {useRef} from 'react';

interface ResizeHandleProps {
  direction: 'horizontal' | 'vertical';
  onDrag: (deltaPx: number) => void;
  className?: string;
}

export function ResizeHandle({direction, onDrag, className = ''}: ResizeHandleProps) {
  const lastPosRef = useRef<number>(0);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    lastPosRef.current = direction === 'horizontal' ? e.clientX : e.clientY;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const pos = direction === 'horizontal' ? e.clientX : e.clientY;
    const delta = pos - lastPosRef.current;
    if (delta !== 0) {
      lastPosRef.current = pos;
      onDrag(delta);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  return (
    <div
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      className={`shrink-0 bg-[#0E0E10] transition-colors hover:bg-[#E64B3D] ${
        direction === 'horizontal'
          ? 'w-[4px] cursor-col-resize'
          : 'h-[4px] cursor-row-resize'
      } ${className}`}
    />
  );
}
