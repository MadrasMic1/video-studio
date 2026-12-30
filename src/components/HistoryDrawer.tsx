import {Clock, RotateCcw, Trash2, X} from 'lucide-react';
import {CURATED_VISUALS} from '../data/presets';
import {IterationRecord} from '../types/studio';
import {formatRelativeTimestamp} from '../utils/studioActions';

interface HistoryDrawerProps {
  isOpen: boolean;
  items: IterationRecord[];
  onClose: () => void;
  onRestore: (record: IterationRecord) => void;
  onDelete: (id: string) => void;
  onClearAll: () => void;
}

export function HistoryDrawer({
  isOpen,
  items,
  onClose,
  onRestore,
  onDelete,
  onClearAll,
}: HistoryDrawerProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <button
        type="button"
        aria-label="Close history panel"
        onClick={onClose}
        className="h-full flex-1 bg-black/60"
      />
      <aside
        aria-label="History and iterations"
        className="flex h-full w-full max-w-[400px] flex-col border-l border-[#27272A] bg-[#121214]"
      >
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-[#27272A] px-5">
          <div className="flex items-center gap-2">
            <h2 className="text-[14px] font-semibold text-[#F4F4F5]">History / Iterations</h2>
            <span className="font-mono text-[12px] tabular-nums text-[#71717A]">{items.length}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="flex h-8 w-8 items-center justify-center rounded-md text-[#A1A1AA] hover:bg-[#1A1A1D] hover:text-[#F4F4F5]"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        <div className="studio-scrollbar flex-1 overflow-y-auto p-4">
          {items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center px-6 text-center">
              <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg border border-[#27272A] bg-[#1A1A1D] text-[#71717A]">
                <Clock className="h-4 w-4" strokeWidth={1.75} />
              </div>
              <p className="text-[14px] font-medium text-[#F4F4F5]">No iterations saved yet</p>
              <p className="mt-1 text-[12px] leading-relaxed text-[#71717A]">
                Generate a video or image to archive your prompt and parameter snapshots locally.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {items.map((item) => {
                const visual = CURATED_VISUALS.find((v) => v.id === item.visualId) ?? CURATED_VISUALS[0];
                const effectiveQuality = item.isUpscaled ? '4K' : item.quality;
                return (
                  <article key={item.id} className="rounded-lg border border-[#27272A] bg-[#1A1A1D] p-3">
                    <div className="flex gap-3">
                      <img
                        src={visual.src}
                        alt={visual.title}
                        referrerPolicy="no-referrer"
                        className="h-16 w-24 shrink-0 rounded-md border border-[#27272A] object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-2 text-[12px] font-medium leading-snug text-[#F4F4F5]">
                          {item.prompt.trim() || `${visual.title} — ${visual.subtitle}`}
                        </p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-mono text-[10px] tabular-nums text-[#71717A]">
                          <span className="capitalize">{item.mode}</span>
                          <span aria-hidden="true">·</span>
                          <span>{item.aspectRatio === 'auto' ? visual.naturalRatio : item.aspectRatio}</span>
                          {item.duration && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{item.duration}s</span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span>{effectiveQuality}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatRelativeTimestamp(item.createdAt)}</span>
                        </div>
                      </div>
                    </div>
                    <div className="mt-3 flex items-center justify-between border-t border-[#27272A] pt-2.5">
                      <button
                        type="button"
                        onClick={() => onRestore(item)}
                        className="inline-flex items-center gap-1.5 rounded-md bg-white px-2.5 py-1 text-[11px] font-semibold text-[#09090B] hover:opacity-90"
                      >
                        <RotateCcw className="h-3 w-3" strokeWidth={2} />
                        Restore
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(item.id)}
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-[#71717A] hover:bg-[#222226] hover:text-[#F4F4F5]"
                      >
                        <Trash2 className="h-3 w-3" strokeWidth={1.75} />
                        Delete
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>

        {items.length > 0 && (
          <div className="shrink-0 border-t border-[#27272A] px-5 py-3">
            <button
              type="button"
              onClick={onClearAll}
              className="w-full rounded-lg border border-[#27272A] py-2 text-[12px] font-medium text-[#A1A1AA] hover:border-[#3F3F46] hover:bg-[#1A1A1D] hover:text-[#F4F4F5]"
            >
              Clear History
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
