import { CheckCircle2, Info, AlertCircle, X } from 'lucide-react';
import type { ToastItem } from '../types';

interface ToastContainerProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-16 z-50 mx-auto flex max-w-[430px] flex-col gap-2 px-4 pt-safe"
    >
      {toasts.map((toast) => {
        const isSuccess = toast.type === 'success';
        const isError = toast.type === 'error';

        return (
          <div
            key={toast.id}
            role="status"
            className={`pointer-events-auto flex items-center gap-2.5 rounded-2xl border px-3.5 py-2.5 shadow-lg backdrop-blur-md transition ${
              isSuccess
                ? 'border-emerald-500/40 bg-emerald-950/90 text-emerald-100 dark:bg-emerald-950/95'
                : isError
                  ? 'border-red-500/40 bg-red-950/90 text-red-100'
                  : 'border-amber-500/40 bg-slate-900/95 text-amber-100'
            }`}
          >
            {isSuccess ? (
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" aria-hidden="true" />
            ) : isError ? (
              <AlertCircle className="h-5 w-5 shrink-0 text-red-400" aria-hidden="true" />
            ) : (
              <Info className="h-5 w-5 shrink-0 text-amber-400" aria-hidden="true" />
            )}
            <p className="min-w-0 flex-1 text-sm font-semibold leading-snug">
              {toast.message}
            </p>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="إغلاق الإشعار"
              className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl text-white/75 transition hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
