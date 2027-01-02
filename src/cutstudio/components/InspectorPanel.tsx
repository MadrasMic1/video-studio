import {
  ChevronDown,
  ChevronRight,
  FlipHorizontal,
  FlipVertical,
  Link2,
  RotateCcw,
  Trash2,
  Unlink2,
} from 'lucide-react';
import React, {useState} from 'react';
import {useCutStudioStore} from '../store';
import {formatBytes, formatDb, framesToTimecode} from '../timecode';
import {
  BlendMode,
  DEFAULT_COMPOSITE,
  DEFAULT_CROP,
  DEFAULT_TRANSFORM,
  InspectorTab,
  TransitionType,
} from '../types';
import {ScrubNumber} from './ScrubNumber';

const TABS: {id: InspectorTab; label: string}[] = [
  {id: 'video', label: 'Video'},
  {id: 'audio', label: 'Audio'},
  {id: 'effects', label: 'Effects'},
  {id: 'transition', label: 'Transition'},
  {id: 'image', label: 'Image'},
  {id: 'file', label: 'File'},
];

const BLEND_MODES: BlendMode[] = [
  'normal',
  'multiply',
  'screen',
  'overlay',
  'darken',
  'lighten',
  'color-dodge',
  'color-burn',
];

function Section({
  title,
  enabled,
  onToggleEnable,
  onReset,
  children,
  defaultOpen = true,
}: {
  title: string;
  enabled?: boolean;
  onToggleEnable?: () => void;
  onReset?: () => void;
  children: React.ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-b border-[#0E0E10]">
      <div className="flex h-[26px] items-center justify-between bg-[#24242A] px-2">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="flex items-center gap-1 text-[11px] font-medium text-[#E0E0E6]"
        >
          {open ? (
            <ChevronDown className="h-3 w-3 text-[#85858C]" />
          ) : (
            <ChevronRight className="h-3 w-3 text-[#85858C]" />
          )}
          <span>{title}</span>
        </button>
        <div className="flex items-center gap-1.5">
          {onReset && (
            <button
              type="button"
              onClick={onReset}
              title={`Reset ${title}`}
              className="rounded-[2px] p-0.5 text-[#85858C] hover:text-white"
            >
              <RotateCcw className="h-3 w-3" />
            </button>
          )}
          {onToggleEnable && (
            <button
              type="button"
              onClick={onToggleEnable}
              title={enabled ? 'Disable section' : 'Enable section'}
              className={`h-[12px] w-[22px] rounded-full p-[1px] transition-colors ${
                enabled ? 'bg-[#E64B3D]' : 'bg-[#42424C]'
              }`}
            >
              <span
                className={`block h-[10px] w-[10px] rounded-full bg-white transition-transform ${
                  enabled ? 'translate-x-[10px]' : 'translate-x-0'
                }`}
              />
            </button>
          )}
        </div>
      </div>
      {open && <div className="space-y-2 p-2">{children}</div>}
    </div>
  );
}

export function InspectorPanel() {
  const {
    inspectorTab,
    setInspectorTab,
    selectedClipIds,
    selectedTransitionId,
    clips,
    transitions,
    mediaItems,
    updateClip,
    setClipSpeed,
    beginTransaction,
    commitTransaction,
    updateEffectOnClip,
    removeEffectFromClip,
    updateTransition,
    removeTransition,
    fps,
  } = useCutStudioStore();

  const selectedClip = clips.find((c) => c.id === selectedClipIds[0]) ?? null;
  const selectedMedia = selectedClip
    ? mediaItems.find((m) => m.id === selectedClip.mediaId) ?? null
    : null;
  const selectedTransition = selectedTransitionId
    ? transitions.find((t) => t.id === selectedTransitionId) ?? null
    : null;

  const hasNothing = !selectedClip && !selectedTransition;

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#28282E] text-[#C8C8CC]">
      {/* Header Tabs */}
      <div className="flex h-[26px] shrink-0 items-center justify-between border-b border-[#0E0E10] bg-[#212126] px-2">
        <span className="text-[11px] font-medium text-white">Inspector</span>
        {selectedClip && (
          <span className="max-w-[160px] truncate text-[10px] text-[#85858C]">
            {selectedClip.name}
          </span>
        )}
      </div>

      <div className="flex h-[26px] shrink-0 items-center border-b border-[#0E0E10] bg-[#232329] px-1">
        {TABS.map((tab) => {
          const active = inspectorTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setInspectorTab(tab.id)}
              className={`flex-1 rounded-[2px] py-1 text-[10px] font-medium transition-colors ${
                active
                  ? 'bg-[#3A3A44] text-white'
                  : 'text-[#85858C] hover:text-[#D0D0D8]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className="cs-scroll min-h-0 flex-1 overflow-y-auto text-[11px]">
        {hasNothing ? (
          <div className="flex h-full items-center justify-center p-4 text-center text-[11px] text-[#71717A]">
            Nothing to inspect
          </div>
        ) : inspectorTab === 'transition' || selectedTransition ? (
          selectedTransition ? (
            <Section title="Transition Properties" defaultOpen>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#85858C]">Type</span>
                <select
                  value={selectedTransition.type}
                  onChange={(e) =>
                    updateTransition(
                      selectedTransition.id,
                      {type: e.target.value as TransitionType},
                      true,
                    )
                  }
                  className="h-[22px] w-[140px] rounded-[2px] border border-[#0E0E10] bg-[#1B1B1F] px-1.5 text-[11px] text-white outline-none"
                >
                  <option value="cross-dissolve">Cross Dissolve</option>
                  <option value="dip-to-color">Dip to Color</option>
                  <option value="wipe">Wipe</option>
                  <option value="audio-cross-fade">Audio Cross Fade</option>
                </select>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#85858C]">Duration (frames)</span>
                <ScrubNumber
                  value={selectedTransition.durationFrames}
                  min={4}
                  max={240}
                  step={1}
                  precision={0}
                  suffix="f"
                  onDragStart={beginTransaction}
                  onDragEnd={commitTransaction}
                  onChange={(v) =>
                    updateTransition(selectedTransition.id, {durationFrames: Math.round(v)})
                  }
                  className="w-[86px]"
                />
              </div>
              {selectedTransition.type === 'dip-to-color' && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#85858C]">Dip Color</span>
                  <input
                    type="color"
                    value={selectedTransition.color || '#000000'}
                    onChange={(e) =>
                      updateTransition(selectedTransition.id, {color: e.target.value})
                    }
                    className="h-[22px] w-[42px] cursor-pointer rounded-[2px] border border-[#0E0E10] bg-transparent"
                  />
                </div>
              )}
              <button
                type="button"
                onClick={() => removeTransition(selectedTransition.id)}
                className="mt-2 flex w-full items-center justify-center gap-1 rounded-[2px] border border-[#0E0E10] bg-[#3A2224] py-1 text-[10.5px] text-[#FF8A80] hover:bg-[#E64B3D] hover:text-white"
              >
                <Trash2 className="h-3 w-3" />
                Remove Transition
              </button>
            </Section>
          ) : (
            <div className="p-4 text-center text-[#71717A]">
              Select a transition on the timeline to inspect.
            </div>
          )
        ) : !selectedClip ? null : inspectorTab === 'video' ? (
          <>
            {/* Title Editor */}
            {selectedClip.kind === 'title' && selectedClip.titleConfig && (
              <Section title="Title" defaultOpen>
                <div className="space-y-1">
                  <label className="text-[10px] text-[#85858C]">Text</label>
                  <input
                    type="text"
                    value={selectedClip.titleConfig.text}
                    onChange={(e) =>
                      updateClip(selectedClip.id, {
                        titleConfig: {...selectedClip.titleConfig!, text: e.target.value},
                        name: e.target.value || 'Title',
                      })
                    }
                    className="h-[24px] w-full rounded-[2px] border border-[#0E0E10] bg-[#1B1B1F] px-2 text-[11px] text-white outline-none focus:border-[#E64B3D]"
                  />
                </div>
                {selectedClip.titleConfig.variant === 'lower-third' && (
                  <div className="space-y-1">
                    <label className="text-[10px] text-[#85858C]">Subtitle</label>
                    <input
                      type="text"
                      value={selectedClip.titleConfig.subtitle ?? ''}
                      onChange={(e) =>
                        updateClip(selectedClip.id, {
                          titleConfig: {...selectedClip.titleConfig!, subtitle: e.target.value},
                        })
                      }
                      className="h-[24px] w-full rounded-[2px] border border-[#0E0E10] bg-[#1B1B1F] px-2 text-[11px] text-white outline-none focus:border-[#E64B3D]"
                    />
                  </div>
                )}
                <div className="grid grid-cols-2 gap-1.5">
                  <div>
                    <label className="text-[10px] text-[#85858C]">Font</label>
                    <select
                      value={selectedClip.titleConfig.fontFamily}
                      onChange={(e) =>
                        updateClip(selectedClip.id, {
                          titleConfig: {...selectedClip.titleConfig!, fontFamily: e.target.value},
                        })
                      }
                      className="mt-0.5 h-[22px] w-full rounded-[2px] border border-[#0E0E10] bg-[#1B1B1F] px-1 text-[10.5px] text-white outline-none"
                    >
                      <option value="Inter, system-ui, sans-serif">Inter / Sans</option>
                      <option value="Georgia, serif">Serif</option>
                      <option value="ui-monospace, monospace">Monospace</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] text-[#85858C]">Size</label>
                    <ScrubNumber
                      value={selectedClip.titleConfig.fontSize}
                      min={12}
                      max={180}
                      precision={0}
                      onDragStart={beginTransaction}
                      onDragEnd={commitTransaction}
                      onChange={(v) =>
                        updateClip(selectedClip.id, {
                          titleConfig: {...selectedClip.titleConfig!, fontSize: Math.round(v)},
                        })
                      }
                      className="mt-0.5"
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#85858C]">Color</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={selectedClip.titleConfig.color}
                      onChange={(e) =>
                        updateClip(selectedClip.id, {
                          titleConfig: {...selectedClip.titleConfig!, color: e.target.value},
                        })
                      }
                      className="h-[20px] w-[32px] cursor-pointer rounded-[2px] border border-[#0E0E10] bg-transparent"
                    />
                    <input
                      type="color"
                      title="Accent / Background Color"
                      value={
                        selectedClip.titleConfig.backgroundColor === 'transparent'
                          ? '#000000'
                          : selectedClip.titleConfig.backgroundColor
                      }
                      onChange={(e) =>
                        updateClip(selectedClip.id, {
                          titleConfig: {
                            ...selectedClip.titleConfig!,
                            backgroundColor: e.target.value,
                          },
                        })
                      }
                      className="h-[20px] w-[32px] cursor-pointer rounded-[2px] border border-[#0E0E10] bg-transparent"
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#85858C]">Alignment</span>
                  <div className="flex gap-0.5">
                    {(['left', 'center', 'right'] as const).map((al) => (
                      <button
                        key={al}
                        type="button"
                        onClick={() =>
                          updateClip(selectedClip.id, {
                            titleConfig: {...selectedClip.titleConfig!, align: al},
                          })
                        }
                        className={`rounded-[2px] px-2 py-0.5 text-[10px] capitalize ${
                          selectedClip.titleConfig?.align === al
                            ? 'bg-[#E64B3D] text-white'
                            : 'bg-[#1B1B1F] text-[#A0A0AA]'
                        }`}
                      >
                        {al}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <ScrubNumber
                    label="X"
                    value={selectedClip.titleConfig.posX}
                    min={-0.5}
                    max={0.5}
                    step={0.01}
                    precision={2}
                    onDragStart={beginTransaction}
                    onDragEnd={commitTransaction}
                    onChange={(v) =>
                      updateClip(selectedClip.id, {
                        titleConfig: {...selectedClip.titleConfig!, posX: v},
                      })
                    }
                  />
                  <ScrubNumber
                    label="Y"
                    value={selectedClip.titleConfig.posY}
                    min={-0.5}
                    max={0.5}
                    step={0.01}
                    precision={2}
                    onDragStart={beginTransaction}
                    onDragEnd={commitTransaction}
                    onChange={(v) =>
                      updateClip(selectedClip.id, {
                        titleConfig: {...selectedClip.titleConfig!, posY: v},
                      })
                    }
                  />
                </div>
              </Section>
            )}

            {/* Solid Color Generator */}
            {selectedClip.kind === 'generator' && selectedClip.generatorConfig && (
              <Section title="Generator" defaultOpen>
                <div className="flex items-center justify-between">
                  <span className="text-[#85858C]">Solid Color</span>
                  <input
                    type="color"
                    value={selectedClip.generatorConfig.color}
                    onChange={(e) =>
                      updateClip(selectedClip.id, {
                        generatorConfig: {kind: 'solid-color', color: e.target.value},
                      })
                    }
                    className="h-[22px] w-[48px] cursor-pointer rounded-[2px] border border-[#0E0E10] bg-transparent"
                  />
                </div>
              </Section>
            )}

            {/* Transform */}
            <Section
              title="Transform"
              enabled={selectedClip.transform.enabled}
              onToggleEnable={() =>
                updateClip(
                  selectedClip.id,
                  {
                    transform: {
                      ...selectedClip.transform,
                      enabled: !selectedClip.transform.enabled,
                    },
                  },
                  true,
                )
              }
              onReset={() =>
                updateClip(selectedClip.id, {transform: {...DEFAULT_TRANSFORM}}, true)
              }
            >
              <div className="flex items-center gap-1.5">
                <span className="w-[56px] shrink-0 text-[#85858C]">Zoom</span>
                <ScrubNumber
                  label="X"
                  value={selectedClip.transform.zoomX}
                  min={0.1}
                  max={5}
                  step={0.01}
                  precision={2}
                  onDragStart={beginTransaction}
                  onDragEnd={commitTransaction}
                  onReset={() =>
                    updateClip(selectedClip.id, {
                      transform: {...selectedClip.transform, zoomX: 1, zoomY: selectedClip.transform.zoomLinked ? 1 : selectedClip.transform.zoomY},
                    })
                  }
                  onChange={(v) =>
                    updateClip(selectedClip.id, {
                      transform: {
                        ...selectedClip.transform,
                        zoomX: v,
                        zoomY: selectedClip.transform.zoomLinked ? v : selectedClip.transform.zoomY,
                      },
                    })
                  }
                  className="flex-1"
                />
                <button
                  type="button"
                  title="Link Zoom X/Y"
                  onClick={() =>
                    updateClip(selectedClip.id, {
                      transform: {
                        ...selectedClip.transform,
                        zoomLinked: !selectedClip.transform.zoomLinked,
                      },
                    })
                  }
                  className={`rounded-[2px] p-1 ${
                    selectedClip.transform.zoomLinked ? 'text-[#E64B3D]' : 'text-[#85858C]'
                  }`}
                >
                  {selectedClip.transform.zoomLinked ? (
                    <Link2 className="h-3 w-3" />
                  ) : (
                    <Unlink2 className="h-3 w-3" />
                  )}
                </button>
                <ScrubNumber
                  label="Y"
                  value={selectedClip.transform.zoomY}
                  min={0.1}
                  max={5}
                  step={0.01}
                  precision={2}
                  onDragStart={beginTransaction}
                  onDragEnd={commitTransaction}
                  onChange={(v) =>
                    updateClip(selectedClip.id, {
                      transform: {
                        ...selectedClip.transform,
                        zoomY: v,
                        zoomX: selectedClip.transform.zoomLinked ? v : selectedClip.transform.zoomX,
                      },
                    })
                  }
                  className="flex-1"
                />
              </div>

              <div className="flex items-center gap-1.5">
                <span className="w-[56px] shrink-0 text-[#85858C]">Position</span>
                <ScrubNumber
                  label="X"
                  value={selectedClip.transform.posX}
                  min={-2000}
                  max={2000}
                  step={1}
                  precision={0}
                  onDragStart={beginTransaction}
                  onDragEnd={commitTransaction}
                  onChange={(v) =>
                    updateClip(selectedClip.id, {
                      transform: {...selectedClip.transform, posX: v},
                    })
                  }
                  className="flex-1"
                />
                <ScrubNumber
                  label="Y"
                  value={selectedClip.transform.posY}
                  min={-2000}
                  max={2000}
                  step={1}
                  precision={0}
                  onDragStart={beginTransaction}
                  onDragEnd={commitTransaction}
                  onChange={(v) =>
                    updateClip(selectedClip.id, {
                      transform: {...selectedClip.transform, posY: v},
                    })
                  }
                  className="flex-1"
                />
              </div>

              <div className="flex items-center gap-1.5">
                <span className="w-[56px] shrink-0 text-[#85858C]">Rotation</span>
                <ScrubNumber
                  value={selectedClip.transform.rotation}
                  min={-360}
                  max={360}
                  step={0.5}
                  precision={1}
                  suffix="°"
                  onDragStart={beginTransaction}
                  onDragEnd={commitTransaction}
                  onChange={(v) =>
                    updateClip(selectedClip.id, {
                      transform: {...selectedClip.transform, rotation: v},
                    })
                  }
                  className="flex-1"
                />
              </div>

              <div className="flex items-center gap-1.5">
                <span className="w-[56px] shrink-0 text-[#85858C]">Anchor</span>
                <ScrubNumber
                  label="X"
                  value={selectedClip.transform.anchorX}
                  min={-0.5}
                  max={0.5}
                  step={0.01}
                  precision={2}
                  onDragStart={beginTransaction}
                  onDragEnd={commitTransaction}
                  onChange={(v) =>
                    updateClip(selectedClip.id, {
                      transform: {...selectedClip.transform, anchorX: v},
                    })
                  }
                  className="flex-1"
                />
                <ScrubNumber
                  label="Y"
                  value={selectedClip.transform.anchorY}
                  min={-0.5}
                  max={0.5}
                  step={0.01}
                  precision={2}
                  onDragStart={beginTransaction}
                  onDragEnd={commitTransaction}
                  onChange={(v) =>
                    updateClip(selectedClip.id, {
                      transform: {...selectedClip.transform, anchorY: v},
                    })
                  }
                  className="flex-1"
                />
              </div>

              <div className="flex items-center justify-between">
                <span className="text-[#85858C]">Flip</span>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      updateClip(
                        selectedClip.id,
                        {
                          transform: {
                            ...selectedClip.transform,
                            flipX: !selectedClip.transform.flipX,
                          },
                        },
                        true,
                      )
                    }
                    className={`rounded-[2px] border border-[#0E0E10] px-2 py-0.5 ${
                      selectedClip.transform.flipX
                        ? 'bg-[#E64B3D] text-white'
                        : 'bg-[#1B1B1F] text-[#A0A0AA]'
                    }`}
                  >
                    <FlipHorizontal className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateClip(
                        selectedClip.id,
                        {
                          transform: {
                            ...selectedClip.transform,
                            flipY: !selectedClip.transform.flipY,
                          },
                        },
                        true,
                      )
                    }
                    className={`rounded-[2px] border border-[#0E0E10] px-2 py-0.5 ${
                      selectedClip.transform.flipY
                        ? 'bg-[#E64B3D] text-white'
                        : 'bg-[#1B1B1F] text-[#A0A0AA]'
                    }`}
                  >
                    <FlipVertical className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </Section>

            {/* Cropping */}
            <Section
              title="Cropping"
              enabled={selectedClip.crop.enabled}
              defaultOpen={false}
              onToggleEnable={() =>
                updateClip(
                  selectedClip.id,
                  {crop: {...selectedClip.crop, enabled: !selectedClip.crop.enabled}},
                  true,
                )
              }
              onReset={() => updateClip(selectedClip.id, {crop: {...DEFAULT_CROP}}, true)}
            >
              {(['left', 'right', 'top', 'bottom'] as const).map((side) => (
                <div key={side} className="flex items-center gap-2">
                  <span className="w-[56px] shrink-0 capitalize text-[#85858C]">{side}</span>
                  <input
                    type="range"
                    min={0}
                    max={48}
                    step={0.5}
                    value={selectedClip.crop[side]}
                    onPointerDown={beginTransaction}
                    onPointerUp={commitTransaction}
                    onChange={(e) =>
                      updateClip(selectedClip.id, {
                        crop: {...selectedClip.crop, [side]: Number(e.target.value)},
                      })
                    }
                    className="h-1 flex-1 accent-[#E64B3D]"
                  />
                  <ScrubNumber
                    value={selectedClip.crop[side]}
                    min={0}
                    max={48}
                    precision={1}
                    suffix="%"
                    onDragStart={beginTransaction}
                    onDragEnd={commitTransaction}
                    onChange={(v) =>
                      updateClip(selectedClip.id, {
                        crop: {...selectedClip.crop, [side]: v},
                      })
                    }
                    className="w-[54px]"
                  />
                </div>
              ))}
            </Section>

            {/* Composite */}
            <Section
              title="Composite"
              enabled={selectedClip.composite.enabled}
              onToggleEnable={() =>
                updateClip(
                  selectedClip.id,
                  {
                    composite: {
                      ...selectedClip.composite,
                      enabled: !selectedClip.composite.enabled,
                    },
                  },
                  true,
                )
              }
              onReset={() =>
                updateClip(selectedClip.id, {composite: {...DEFAULT_COMPOSITE}}, true)
              }
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#85858C]">Blend Mode</span>
                <select
                  value={selectedClip.composite.blendMode}
                  onChange={(e) =>
                    updateClip(
                      selectedClip.id,
                      {
                        composite: {
                          ...selectedClip.composite,
                          blendMode: e.target.value as BlendMode,
                        },
                      },
                      true,
                    )
                  }
                  className="h-[22px] w-[140px] rounded-[2px] border border-[#0E0E10] bg-[#1B1B1F] px-1.5 text-[11px] capitalize text-white outline-none"
                >
                  {BLEND_MODES.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-[56px] shrink-0 text-[#85858C]">Opacity</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={selectedClip.composite.opacity}
                  onPointerDown={beginTransaction}
                  onPointerUp={commitTransaction}
                  onChange={(e) =>
                    updateClip(selectedClip.id, {
                      composite: {
                        ...selectedClip.composite,
                        opacity: Number(e.target.value),
                      },
                    })
                  }
                  className="h-1 flex-1 accent-[#E64B3D]"
                />
                <ScrubNumber
                  value={selectedClip.composite.opacity}
                  min={0}
                  max={100}
                  precision={0}
                  suffix="%"
                  onDragStart={beginTransaction}
                  onDragEnd={commitTransaction}
                  onChange={(v) =>
                    updateClip(selectedClip.id, {
                      composite: {...selectedClip.composite, opacity: Math.round(v)},
                    })
                  }
                  className="w-[54px]"
                />
              </div>
            </Section>

            {/* Speed Change */}
            <Section
              title="Speed Change"
              defaultOpen={false}
              onReset={() => setClipSpeed([selectedClip.id], 1)}
            >
              <div className="flex items-center gap-2">
                <span className="w-[56px] shrink-0 text-[#85858C]">Speed</span>
                <div className="flex flex-1 gap-1">
                  {[0.25, 0.5, 1, 1.5, 2, 4].map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => setClipSpeed([selectedClip.id], sp)}
                      className={`flex-1 rounded-[2px] py-0.5 text-[10px] ${
                        selectedClip.speed === sp
                          ? 'bg-[#E64B3D] text-white'
                          : 'bg-[#1B1B1F] text-[#A0A0AA] hover:text-white'
                      }`}
                    >
                      {sp}x
                    </button>
                  ))}
                </div>
              </div>
            </Section>
          </>
        ) : inspectorTab === 'audio' ? (
          <Section
            title="Volume & Pan"
            onReset={() => updateClip(selectedClip.id, {volume: 0, pan: 0}, true)}
          >
            <div className="flex items-center gap-2">
              <span className="w-[56px] shrink-0 text-[#85858C]">Volume</span>
              <input
                type="range"
                min={-48}
                max={12}
                step={0.5}
                value={selectedClip.volume}
                onPointerDown={beginTransaction}
                onPointerUp={commitTransaction}
                onChange={(e) =>
                  updateClip(selectedClip.id, {volume: Number(e.target.value)})
                }
                className="h-1 flex-1 accent-[#3F8F5F]"
              />
              <span className="w-[52px] text-right font-mono text-[10px] tabular-nums text-white">
                {formatDb(selectedClip.volume)}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-[56px] shrink-0 text-[#85858C]">Pan</span>
              <input
                type="range"
                min={-1}
                max={1}
                step={0.05}
                value={selectedClip.pan}
                onPointerDown={beginTransaction}
                onPointerUp={commitTransaction}
                onChange={(e) =>
                  updateClip(selectedClip.id, {pan: Number(e.target.value)})
                }
                className="h-1 flex-1 accent-[#C8C8CC]"
              />
              <ScrubNumber
                value={selectedClip.pan}
                min={-1}
                max={1}
                step={0.05}
                precision={2}
                onDragStart={beginTransaction}
                onDragEnd={commitTransaction}
                onChange={(v) => updateClip(selectedClip.id, {pan: v})}
                className="w-[52px]"
              />
            </div>
            <div className="flex items-center gap-2">
              <span className="w-[56px] shrink-0 text-[#85858C]">Fade In</span>
              <ScrubNumber
                value={selectedClip.fadeIn}
                min={0}
                max={Math.floor(selectedClip.durationFrames / 2)}
                precision={0}
                suffix="f"
                onDragStart={beginTransaction}
                onDragEnd={commitTransaction}
                onChange={(v) => updateClip(selectedClip.id, {fadeIn: Math.round(v)})}
                className="flex-1"
              />
              <span className="text-[#85858C]">Out</span>
              <ScrubNumber
                value={selectedClip.fadeOut}
                min={0}
                max={Math.floor(selectedClip.durationFrames / 2)}
                precision={0}
                suffix="f"
                onDragStart={beginTransaction}
                onDragEnd={commitTransaction}
                onChange={(v) => updateClip(selectedClip.id, {fadeOut: Math.round(v)})}
                className="flex-1"
              />
            </div>
          </Section>
        ) : inspectorTab === 'effects' ? (
          selectedClip.effects.length === 0 ? (
            <div className="p-4 text-center text-[#71717A]">
              No filters applied. Drag a filter from the Effects panel onto this clip.
            </div>
          ) : (
            selectedClip.effects.map((fx) => (
              <Section
                key={fx.id}
                title={fx.name}
                enabled={fx.enabled}
                onToggleEnable={() =>
                  updateEffectOnClip(selectedClip.id, fx.id, {enabled: !fx.enabled}, true)
                }
                onReset={() => removeEffectFromClip(selectedClip.id, fx.id)}
              >
                {Object.entries(fx.params).map(([key, val]) => (
                  <div key={key} className="flex items-center gap-2">
                    <span className="w-[72px] shrink-0 capitalize text-[#85858C]">{key}</span>
                    <input
                      type="range"
                      min={key === 'blur' || key === 'amount' && fx.type === 'blur' ? 0 : key === 'intensity' ? 0 : -100}
                      max={key === 'amount' && fx.type === 'blur' ? 30 : 100}
                      step={1}
                      value={Number(val)}
                      onPointerDown={beginTransaction}
                      onPointerUp={commitTransaction}
                      onChange={(e) =>
                        updateEffectOnClip(selectedClip.id, fx.id, {
                          params: {...fx.params, [key]: Number(e.target.value)},
                        })
                      }
                      className="h-1 flex-1 accent-[#E64B3D]"
                    />
                    <span className="w-[34px] text-right font-mono text-[10px] text-white">
                      {String(val)}
                    </span>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => removeEffectFromClip(selectedClip.id, fx.id)}
                  className="flex w-full items-center justify-center gap-1 rounded-[2px] border border-[#0E0E10] bg-[#1B1B1F] py-0.5 text-[10px] text-[#A0A0AA] hover:text-[#E64B3D]"
                >
                  <Trash2 className="h-2.5 w-2.5" /> Remove Filter
                </button>
              </Section>
            ))
          )
        ) : inspectorTab === 'image' ? (
          <div className="p-4 text-[11px] text-[#85858C]">
            <p className="mb-1 text-[#C8C8CC]">Image Adjustments</p>
            <p>Use the Effects panel filters (Blur, Brightness/Contrast, Saturation, Black &amp; White) for live image grading.</p>
          </div>
        ) : (
          <Section title="File Metadata" defaultOpen>
            <div className="space-y-1.5 text-[11px]">
              <div className="flex justify-between gap-2">
                <span className="text-[#85858C]">Clip Name</span>
                <span className="truncate text-white">{selectedClip.name}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#85858C]">Type</span>
                <span className="uppercase text-white">{selectedClip.kind}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#85858C]">Resolution</span>
                <span className="font-mono text-white">
                  {selectedMedia?.width
                    ? `${selectedMedia.width}×${selectedMedia.height}`
                    : '—'}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#85858C]">Duration</span>
                <span className="font-mono tabular-nums text-white">
                  {framesToTimecode(selectedClip.durationFrames, fps)}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#85858C]">Source Start</span>
                <span className="font-mono tabular-nums text-white">
                  {framesToTimecode(selectedClip.sourceInFrame, fps)}
                </span>
              </div>
              {selectedMedia && (
                <>
                  <div className="flex justify-between gap-2">
                    <span className="text-[#85858C]">MIME</span>
                    <span className="truncate font-mono text-[10px] text-[#C8C8CC]">
                      {selectedMedia.mimeType}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[#85858C]">File Size</span>
                    <span className="font-mono text-white">
                      {formatBytes(selectedMedia.fileSize)}
                    </span>
                  </div>
                </>
              )}
            </div>
          </Section>
        )}
      </div>
    </div>
  );
}
