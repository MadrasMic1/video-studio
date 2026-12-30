import {RotateCcw, X} from 'lucide-react';
import {ReactNode, useEffect} from 'react';

interface CinemaModalShellProps {
  isOpen: boolean;
  onClose: () => void;
  onResetAll: () => void;
  title?: string;
  subtitle?: string;
  maxWidthClass?: string;
  children: ReactNode;
}

export function CinemaModalShell({
  isOpen,
  onClose,
  onResetAll,
  title,
  subtitle,
  maxWidthClass = 'max-w-[1040px]',
  children,
}: CinemaModalShellProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6">
      {/* Matte dark backdrop */}
      <button
        type="button"
        aria-label="Close modal backdrop"
        onClick={onClose}
        className="fixed inset-0 bg-black/75 backdrop-blur-[2px]"
      />

      {/* Modal card */}
      <div
        role="dialog"
        aria-modal="true"
        className={`modal-enter relative z-10 flex max-h-[88vh] w-full ${maxWidthClass} flex-col overflow-hidden rounded-2xl border border-[#27272A] bg-[#141416] text-[#F4F4F5] shadow-2xl`}
      >
        {/* Top utility row */}
        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-[#27272A] px-6 py-4">
          <div className="min-w-0">
            {title && (
              <h2 className="truncate text-[16px] font-semibold tracking-[-0.02em] text-[#F4F4F5]">
                {title}
              </h2>
            )}
            {subtitle && (
              <p className="mt-0.5 truncate text-[12px] text-[#71717A]">{subtitle}</p>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={onResetAll}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-[#27272A] bg-[#1A1A1D] px-3.5 py-1.5 text-[12px] font-medium text-[#A1A1AA] transition-colors hover:border-[#3F3F46] hover:bg-[#222226] hover:text-[#F4F4F5]"
            >
              <RotateCcw className="h-3 w-3" strokeWidth={1.85} />
              Reset all
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-[#27272A] bg-[#1A1A1D] text-[#A1A1AA] transition-colors hover:border-[#3F3F46] hover:bg-[#222226] hover:text-[#F4F4F5]"
            >
              <X className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto studio-scrollbar">{children}</div>
      </div>
    </div>
  );
}
