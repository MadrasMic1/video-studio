import {
  Blend,
  Folder,
  Palette,
  SlidersHorizontal,
  Type,
  Waves,
} from 'lucide-react';
import React, {useState} from 'react';
import {getPlayheadFrame, useCutStudioStore} from '../store';
import {EFFECT_CATALOG} from '../types';

const CATEGORIES = [
  'All',
  'Video Transitions',
  'Audio Transitions',
  'Titles',
  'Generators',
  'Filters',
] as const;

export function EffectsPanel() {
  const [selectedCategory, setSelectedCategory] = useState<(typeof CATEGORIES)[number]>('All');
  const {
    selectedClipIds,
    addEffectToClip,
    insertTitleOrGenerator,
    addDefaultTransitionAtPlayhead,
    addTransition,
    clips,
    tracks,
  } = useCutStudioStore();

  const items = EFFECT_CATALOG.filter((item) =>
    selectedCategory === 'All' ? true : item.category === selectedCategory,
  );

  const handleDragStart = (e: React.DragEvent, item: (typeof EFFECT_CATALOG)[number]) => {
    e.dataTransfer.setData('application/x-cutstudio-effect', JSON.stringify(item));
    e.dataTransfer.effectAllowed = 'copy';
  };

  const handleQuickApply = (item: (typeof EFFECT_CATALOG)[number]) => {
    if (item.kind === 'filter' && item.effectType) {
      if (selectedClipIds.length > 0) {
        addEffectToClip(selectedClipIds[0], item.effectType);
      }
      return;
    }
    if (item.kind === 'title') {
      insertTitleOrGenerator('title', item.titleVariant ?? 'text', null, getPlayheadFrame());
      return;
    }
    if (item.kind === 'generator') {
      insertTitleOrGenerator('generator', 'solid-color', null, getPlayheadFrame());
      return;
    }
    if (item.kind === 'transition' && item.transitionType) {
      if (selectedClipIds.length > 0) {
        const clip = clips.find((c) => c.id === selectedClipIds[0]);
        if (clip) {
          addTransition(clip.trackId, clip.startFrame + clip.durationFrames, item.transitionType, 24);
          return;
        }
      }
      const vTrack = tracks.find((t) => t.kind === 'video' && t.order === 0);
      if (vTrack && item.transitionType !== 'audio-cross-fade') {
        addDefaultTransitionAtPlayhead();
      }
    }
  };

  const iconFor = (cat: string) => {
    switch (cat) {
      case 'Video Transitions':
        return <Blend className="h-3.5 w-3.5 text-[#4A7BA6]" />;
      case 'Audio Transitions':
        return <Waves className="h-3.5 w-3.5 text-[#3F8F5F]" />;
      case 'Titles':
        return <Type className="h-3.5 w-3.5 text-[#B08A5B]" />;
      case 'Generators':
        return <Palette className="h-3.5 w-3.5 text-[#9B7BB8]" />;
      default:
        return <SlidersHorizontal className="h-3.5 w-3.5 text-[#E64B3D]" />;
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-[#28282E] text-[#C8C8CC]">
      <div className="flex h-[26px] shrink-0 items-center justify-between border-b border-[#0E0E10] bg-[#212126] px-2">
        <span className="text-[11px] font-medium text-white">Effects</span>
        <span className="text-[10px] text-[#85858C]">Drag to timeline</span>
      </div>

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Category Tree */}
        <div className="cs-scroll w-[108px] shrink-0 overflow-y-auto border-r border-[#0E0E10] bg-[#232329] p-1">
          {CATEGORIES.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`flex w-full items-center gap-1 rounded-[2px] px-1.5 py-1 text-left text-[10.5px] ${
                  active
                    ? 'bg-[#3A3A44] text-white'
                    : 'text-[#A0A0AA] hover:bg-[#2D2D36] hover:text-white'
                }`}
              >
                <Folder className="h-3 w-3 shrink-0 text-[#85858C]" />
                <span className="truncate">{cat}</span>
              </button>
            );
          })}
        </div>

        {/* Items list */}
        <div className="cs-scroll min-w-0 flex-1 overflow-y-auto p-1">
          <div className="space-y-0.5">
            {items.map((item) => (
              <div
                key={item.id}
                draggable
                onDragStart={(e) => handleDragStart(e, item)}
                onDoubleClick={() => handleQuickApply(item)}
                title={`${item.description} — Drag onto clip/cut or double-click to apply`}
                className="flex cursor-grab items-center gap-2 rounded-[2px] border border-transparent px-1.5 py-1 text-[11px] hover:border-[#4A4A55] hover:bg-[#32323B] active:cursor-grabbing"
              >
                {iconFor(item.category)}
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[#D8D8DE]">{item.name}</div>
                  <div className="truncate text-[9.5px] text-[#85858C]">{item.category}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
