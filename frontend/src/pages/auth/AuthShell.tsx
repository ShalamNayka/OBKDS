import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Logo } from '@/components/Logo';
import { LanguageSelector } from '@/components/LanguageSelector';
import { ThemeSelector } from '@/components/ThemeToggle';
import { useT } from '@/i18n/I18nContext';

export function AuthShell({ title, subtitle, children }: { title: string; subtitle: ReactNode; children: ReactNode }) {
  const t = useT();
  return (
    <div className="themed grid min-h-screen bg-slate-50 lg:grid-cols-2">
      <div className="flex flex-col justify-center px-4 py-12 sm:px-12 lg:px-20">
        <div className="mb-10 flex items-center justify-between gap-4">
          <Link to="/">
            <Logo />
          </Link>
          <div className="flex items-center gap-2">
            <LanguageSelector />
            <ThemeSelector />
          </div>
        </div>
        <div className="w-full max-w-md">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{title}</h1>
          <p className="mt-2 text-sm text-slate-600">{subtitle}</p>
          <div className="mt-8">{children}</div>
        </div>
      </div>
      <div className="relative hidden overflow-hidden bg-gradient-to-br from-brand-800 via-brand-700 to-accent-600 lg:block">
        <div className="hero-grid absolute inset-0 opacity-30" />
        <div className="relative flex h-full flex-col justify-end p-16 text-white">
          <p className="text-3xl font-bold leading-snug">“{t('Detect outdated knowledge. Prevent incorrect business decisions.')}”</p>
          <p className="mt-4 text-brand-100">{t('AI-powered verification for policies, procedures, FAQs and training material.')}</p>
        </div>
      </div>
    </div>
  );
}
