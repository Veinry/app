import { useEffect } from 'react';
import { AlertTriangle, X } from 'lucide-react';

export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'danger',
  busy = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'accent';
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) {
        onCancel();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [busy, onCancel, open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      onClick={() => {
        if (!busy) onCancel();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="mc-panel max-h-[calc(100vh-2rem)] w-full max-w-md overflow-y-auto p-6 space-y-4"
      >
        <div className="flex items-start justify-between gap-3 border-b-2 border-border pb-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <AlertTriangle
              className={`h-5 w-5 shrink-0 ${
                tone === 'danger' ? 'text-status-err' : 'text-accent'
              }`}
            />
            <h2 className="truncate text-lg font-black text-main">{title}</h2>
          </div>
          <button
            type="button"
            aria-label="Close confirmation"
            disabled={busy}
            onClick={onCancel}
            className="cursor-pointer p-1 text-muted hover:text-main disabled:opacity-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="text-sm leading-relaxed text-muted">{message}</p>

        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="mc-btn cursor-pointer px-4 py-2 text-xs font-bold disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`cursor-pointer px-4 py-2 text-xs font-extrabold uppercase disabled:opacity-50 ${
              tone === 'danger' ? 'mc-btn-danger' : 'mc-btn-accent'
            }`}
          >
            {busy ? 'Working...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
