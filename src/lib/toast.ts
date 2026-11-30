type ToastVariant = "default" | "success" | "error";

export interface ToastConfirm {
  title: string;
  description?: string;
  confirmLabel: string;
}

export interface ToastItem {
  id: string;
  message: string;
  variant: ToastVariant;
  actionLabel?: string;
  onAction?: () => void;
  /** Set when the action deletes or removes something: it runs only after this dialog is accepted. */
  confirm?: ToastConfirm;
  /** True during the exit animation, just before removal. */
  leaving?: boolean;
}

type Listener = (toasts: ToastItem[]) => void;

const EXIT_MS = 220;
let toasts: ToastItem[] = [];
const listeners = new Set<Listener>();

function emit() {
  for (const l of listeners) l([...toasts]);
}

export function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  listener([...toasts]);
  return () => listeners.delete(listener);
}

export function dismissToast(id: string): void {
  if (!toasts.some((t) => t.id === id && !t.leaving)) return;
  toasts = toasts.map((t) => (t.id === id ? { ...t, leaving: true } : t));
  emit();
  setTimeout(() => {
    toasts = toasts.filter((t) => t.id !== id);
    emit();
  }, EXIT_MS);
}

export function showToast(
  message: string,
  opts: { variant?: ToastVariant; durationMs?: number; actionLabel?: string; onAction?: () => void; confirm?: ToastConfirm } = {}
): void {
  const id = crypto.randomUUID();
  const { variant = "default", actionLabel, onAction, confirm } = opts;
  toasts = [...toasts, { id, message, variant, actionLabel, onAction, confirm }];
  emit();
  setTimeout(() => dismissToast(id), opts.durationMs ?? 3500);
}
