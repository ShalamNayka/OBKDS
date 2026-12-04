import { useCallback, useState } from 'react';
import { Check, ChevronDown, Languages } from 'lucide-react';
import { LANGUAGES, useI18n } from '@/i18n/I18nContext';
import { useClickOutside } from '@/hooks/useClickOutside';
import { cn } from '@/lib/utils';

/**
 * Language dropdown for the top bars (public website, login, and the app beside the bell).
 * Labels are shown in their own script so people can find their language.
 */
export function LanguageSelector({ className, compact = false }: { className?: string; compact?: boolean }) {
  const { lang, setLang, t } = useI18n();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const ref = useClickOutside(close);
  const current = LANGUAGES.find((l) => l.code === lang) ?? LANGUAGES[0];

  return (
    <div ref={ref} className={cn('relative', className)}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        onKeyDown={(e) => e.key === 'Escape' && close()}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${t('Language')}: ${current.native}`}
        title={t('Language')}
        className="flex items-center gap-1.5 rounded-lg px-2 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
      >
        <Languages className="h-5 w-5" aria-hidden />
        {!compact && <span className="hidden sm:inline">{current.native}</span>}
        <ChevronDown className={cn('h-3.5 w-3.5 transition-transform', open && 'rotate-180')} aria-hidden />
      </button>
      {open && (
        <div role="menu" aria-label={t('Language')} className="absolute right-0 top-11 z-50 w-48 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl">
          {LANGUAGES.map((l) => (
            <button
              key={l.code}
              type="button"
              role="menuitemradio"
              aria-checked={l.code === lang}
              lang={l.code}
              onClick={() => {
                setLang(l.code);
                close();
              }}
              className={cn(
                'flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-slate-50',
                l.code === lang ? 'font-semibold text-brand-700' : 'text-slate-700',
              )}
            >
              <span>
                {l.native}
                {l.code !== 'en' && <span className="ml-1.5 text-xs font-normal text-slate-400">{l.english}</span>}
              </span>
              {l.code === lang && <Check className="h-4 w-4" aria-hidden />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
