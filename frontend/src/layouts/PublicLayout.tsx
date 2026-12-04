import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { LanguageSelector } from '@/components/LanguageSelector';
import { Logo } from '@/components/Logo';
import { ThemeSelector } from '@/components/ThemeToggle';
import { useAuth } from '@/context/AuthContext';
import { useI18n } from '@/i18n/I18nContext';
import { cn } from '@/lib/utils';

const NAV = [
  { to: '/features', label: 'Features' },
  { to: '/how-it-works', label: 'How It Works' },
  { to: '/solutions', label: 'Solutions' },
  { to: '/industries', label: 'Industries' },
  { to: '/security', label: 'Security' },
  { to: '/about', label: 'About' },
];

export function PublicLayout() {
  const [open, setOpen] = useState(false);
  const { user } = useAuth();
  const location = useLocation();
  const { t, lang } = useI18n();
  // Kannada / Hindi / Telugu / Tamil labels are much longer than English: show the inline
  // menu only on very wide screens (and let the header use more width there).
  const long = lang !== 'en';
  const inline = long ? '2xl:flex' : 'lg:flex';
  const compact = long ? '2xl:hidden' : 'lg:hidden';

  // Close the mobile menu and scroll to top whenever the page changes.
  useEffect(() => {
    setOpen(false);
    window.scrollTo?.(0, 0);
  }, [location.pathname]);

  return (
    <div className="themed flex min-h-screen flex-col bg-white text-slate-900">
      <header className="sticky top-0 z-40 border-b border-slate-200/70 bg-white/85 backdrop-blur">
        <div className={cn('container-page flex h-16 items-center justify-between gap-4', long && '2xl:max-w-[1600px]')}>
          <Link to="/" aria-label={t('OBKDS home')}>
            <Logo />
          </Link>
          <nav className={cn('hidden items-center gap-0.5', inline)}>
            {NAV.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                className={({ isActive }) =>
                  cn(
                    'whitespace-nowrap rounded-md px-2.5 py-2 text-sm font-medium transition-colors',
                    isActive ? 'text-brand-700' : 'text-slate-600 hover:text-slate-900',
                  )
                }
              >
                {t(n.label)}
              </NavLink>
            ))}
          </nav>
          <div className={cn('hidden shrink-0 items-center gap-3 whitespace-nowrap', inline)}>
            <ThemeSelector iconOnly />
            <LanguageSelector />
            {user ? (
              <Link to="/app/dashboard" className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700">
                {t('Open app')}
              </Link>
            ) : (
              <>
                <Link to="/login" className="text-sm font-semibold text-slate-700 hover:text-slate-900">
                  {t('Log in')}
                </Link>
                <Link to="/demo" className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-brand-700">
                  {t('Request a demo')}
                </Link>
              </>
            )}
          </div>
          <div className={cn('flex items-center gap-1', compact)}>
            <LanguageSelector compact />
            <button className="rounded-md p-2 text-slate-600" onClick={() => setOpen((v) => !v)} aria-label={t('Toggle menu')}>
              {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
            </button>
          </div>
        </div>
        {open && (
          <div className={cn('border-t border-slate-200 bg-white', compact)}>
            <nav className="container-page flex flex-col py-3">
              {NAV.map((n) => (
                <NavLink key={n.to} to={n.to} className="rounded-md px-2 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50">
                  {t(n.label)}
                </NavLink>
              ))}
              <div className="mt-2 flex items-center justify-between px-2">
                <span className="text-sm font-medium text-slate-700">{t('Theme')}</span>
                <ThemeSelector />
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3">
                <Link to={user ? '/app/dashboard' : '/login'} className="rounded-lg border border-slate-300 px-3 py-2 text-center text-sm font-semibold text-slate-700">
                  {user ? t('Open app') : t('Log in')}
                </Link>
                <Link to="/demo" className="rounded-lg bg-brand-600 px-3 py-2 text-center text-sm font-semibold text-white">
                  {t('Request a demo')}
                </Link>
              </div>
            </nav>
          </div>
        )}
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="theme-fixed bg-slate-950 text-slate-400">
        <div className="container-page grid gap-10 py-14 md:grid-cols-5">
          <div className="md:col-span-2">
            <Logo light />
            <p className="mt-4 max-w-xs text-sm leading-6">{t('Detect outdated knowledge. Prevent incorrect business decisions.')}</p>
          </div>
          {[
            { title: 'Product', links: [['Features', '/features'], ['How It Works', '/how-it-works'], ['Security', '/security']] },
            { title: 'Solutions', links: [['By team', '/solutions'], ['Industries', '/industries'], ['Request a demo', '/demo']] },
            { title: 'Company', links: [['About', '/about'], ['Log in', '/login'], ['Create account', '/register']] },
          ].map((col) => (
            <div key={col.title}>
              <h4 className="text-sm font-semibold text-white">{t(col.title)}</h4>
              <ul className="mt-4 space-y-2.5 text-sm">
                {col.links.map(([label, to]) => (
                  <li key={to}>
                    <Link to={to as string} className="hover:text-white">
                      {t(label as string)}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="border-t border-slate-800">
          <div className="container-page flex flex-col justify-between gap-2 py-6 text-xs sm:flex-row">
            <p>{t('© {year} OBKDS. Built as an academic project.', { year: new Date().getFullYear() })}</p>
            <p>{t('Open-source stack')} · React · FastAPI · PostgreSQL · pgvector</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
