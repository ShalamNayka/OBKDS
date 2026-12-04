// Global language selection (English, Kannada, Hindi, Telugu, Tamil).
//
// How it works
// - Code is written in English and wraps visible text in t():  t('Documents')
// - The English text is the lookup key; src/i18n/locales/*.ts hold the translations.
// - Missing translation -> the English text is shown, so nothing ever breaks.
// - The choice is saved in localStorage ("obkds-lang") and applies to every page.
// - User content (document titles, findings, AI answers) is never passed to t(), so it stays as-is.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { setDateLocale } from '@/lib/utils';
import { DICTIONARY } from './locales';
import type { Lang } from './types';

export type { Lang } from './types';
export const LANG_KEY = 'obkds-lang';

export const LANGUAGES: { code: Lang; native: string; english: string }[] = [
  { code: 'en', native: 'English', english: 'English' },
  { code: 'kn', native: 'ಕನ್ನಡ', english: 'Kannada' },
  { code: 'hi', native: 'हिन्दी', english: 'Hindi' },
  { code: 'te', native: 'తెలుగు', english: 'Telugu' },
  { code: 'ta', native: 'தமிழ்', english: 'Tamil' },
];

const isLang = (v: unknown): v is Lang => LANGUAGES.some((l) => l.code === v);

export type Vars = Record<string, string | number>;
export type TFunction = (text: string, vars?: Vars) => string;

/** Translate one English string into `lang` and fill in {placeholders}. */
export function translate(lang: Lang, text: string, vars?: Vars): string {
  const out = lang === 'en' ? text : (DICTIONARY[text]?.[lang] ?? text);
  return vars ? out.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : out;
}

function initialLang(): Lang {
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (isLang(saved)) return saved;
  } catch {
    /* storage unavailable (private mode) */
  }
  // First visit: use the browser language if we support it (e.g. "kn-IN" -> "kn").
  const browser = typeof navigator !== 'undefined' ? navigator.language?.slice(0, 2) : 'en';
  return isLang(browser) ? browser : 'en';
}

interface I18nValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: TFunction;
}

// Default value = English, so components also work without the provider (e.g. in unit tests).
const I18nContext = createContext<I18nValue>({ lang: 'en', setLang: () => undefined, t: (text, vars) => translate('en', text, vars) });

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>(initialLang);
  setDateLocale(lang); // dates / "time ago" follow the language (safe to repeat on every render)

  useEffect(() => {
    document.documentElement.lang = lang; // screen readers + correct font shaping
    try {
      localStorage.setItem(LANG_KEY, lang);
    } catch {
      /* ignore */
    }
  }, [lang]);

  const t = useCallback<TFunction>((text, vars) => translate(lang, text, vars), [lang]);
  const value = useMemo(() => ({ lang, setLang, t }), [lang, t]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export const useI18n = () => useContext(I18nContext);
/** Shortcut used by components: `const t = useT();` then `t('Documents')`. */
export const useT = () => useContext(I18nContext).t;
