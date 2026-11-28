import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { ToastItem, ToastType } from '../types/attendance';

interface ToastStackProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

const TOAST_STYLES: Record<ToastType, string> = {
  success: 'bg-emerald-950/95 border-emerald-500/50 text-emerald-100',
  error: 'bg-rose-950/95 border-rose-500/50 text-rose-100',
  warning: 'bg-amber-950/95 border-pt-gold/60 text-amber-100',
  info: 'bg-pt-card/95 border-pt-border text-zinc-100',
};

function ToastIcon({ type }: { type: ToastType }) {
  const cls = 'w-4 h-4 shrink-0';
  if (type === 'success') return <CheckCircle2 className={`${cls} text-emerald-400`} />;
  if (type === 'error') return <XCircle className={`${cls} text-rose-400`} />;
  if (type === 'warning') return <AlertTriangle className={`${cls} text-pt-gold`} />;
  return <Info className={`${cls} text-sky-400`} />;
}

export function ToastStack({ toasts, onDismiss }: ToastStackProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed top-4 right-4 z-50 flex flex-col gap-2.5 max-w-sm w-[calc(100%-2rem)] pointer-events-none"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`pointer-events-auto flex items-start gap-2.5 px-4 py-3 rounded-xl border shadow-xl backdrop-blur-md text-xs font-semibold leading-relaxed ${TOAST_STYLES[toast.type]}`}
        >
          <div className="mt-0.5">
            <ToastIcon type={toast.type} />
          </div>
          <span className="flex-1">{toast.message}</span>
          <button
            type="button"
            onClick={() => onDismiss(toast.id)}
            aria-label="Đóng thông báo"
            className="text-zinc-400 hover:text-white p-0.5 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
