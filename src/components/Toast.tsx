import {Check, X} from 'lucide-react';
import {ToastMessage} from '../types/studio';

interface ToastProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
}

export function Toast({toast, onDismiss}: ToastProps) {
  if (!toast) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="toast-enter fixed bottom-5 right-5 z-50 flex max-w-sm items-start gap-3 rounded-lg border border-[#27272A] bg-[#18181B] px-4 py-3 text-[#F4F4F5]"
    >
      <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-white text-[#09090B]">
        <Check className="h-2.5 w-2.5" strokeWidth={3} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-semibold leading-snug">{toast.title}</p>
        {toast.description && (
          <p className="mt-0.5 text-[12px] leading-snug text-[#A1A1AA]">{toast.description}</p>
        )}
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notification"
        className="shrink-0 rounded p-0.5 text-[#71717A] transition-colors hover:bg-[#222226] hover:text-[#F4F4F5]"
      >
        <X className="h-3.5 w-3.5" strokeWidth={1.75} />
      </button>
    </div>
  );
}
