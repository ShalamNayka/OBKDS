import { useT } from '@/i18n/I18nContext';
import { translateMessage } from '@/lib/validation';
// Minimal toast notifications without a library: a tiny event emitter + a
// <Toaster/> component that listens and shows messages for 4 seconds.
import { useEffect, useState } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { cn } from '@/lib/utils';

type ToastKind = 'success' | 'error' | 'info';
interface ToastItem {
  id: number;
  kind: ToastKind;
  message: string;
}

type Listener = (t: ToastItem) => void;
const listeners = new Set<Listener>();
let counter = 0;

function emit(kind: ToastKind, message: string) {
  counter += 1;
  const item = { id: counter, kind, message };
  listeners.forEach((l) => l(item));
}

export const toast = {
  success: (m: string) => emit('success', m),
  error: (m: string) => emit('error', m),
  info: (m: string) => emit('info', m),
  /** Convenience: show the message of any thrown error. */
  fromError: (e: unknown) => emit('error', e instanceof Error ? e.message : 'Something went wrong'),
};

export function Toaster() {
  const [items, setItems] = useState<ToastItem[]>([]);
  const tr = useT();

  useEffect(() => {
    const listener: Listener = (t) => {
      setItems((prev) => [...prev, t]);
      window.setTimeout(() => setItems((prev) => prev.filter((p) => p.id !== t.id)), 4000);
    };
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  return (
    <div className="themed pointer-events-none fixed bottom-4 right-4 z-[60] flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0">
      {items.map((t) => {
        const Icon = t.kind === 'success' ? CheckCircle2 : t.kind === 'error' ? AlertCircle : Info;
        return (
          <div
            key={t.id}
            role="status"
            className={cn('pointer-events-auto flex items-start gap-3 rounded-xl border bg-white p-4 text-sm shadow-lg', {
              'border-emerald-200': t.kind === 'success',
              'border-rose-200': t.kind === 'error',
              'border-slate-200': t.kind === 'info',
            })}
          >
            <Icon
              className={cn('mt-0.5 h-5 w-5 shrink-0', {
                'text-emerald-500': t.kind === 'success',
                'text-rose-500': t.kind === 'error',
                'text-brand-500': t.kind === 'info',
              })}
            />
            <p className="flex-1 text-slate-700">{translateMessage(tr, t.message)}</p>
            <button onClick={() => setItems((prev) => prev.filter((p) => p.id !== t.id))} aria-label={tr('Dismiss')} className="text-slate-400 hover:text-slate-600">
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
