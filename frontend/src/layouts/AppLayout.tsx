import { useCallback, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Bell, ChevronRight, FileText, GitCompareArrows, ChevronLeft, LogOut, Menu, Search, Settings, TriangleAlert, User as UserIcon, X } from 'lucide-react';
import { api } from '@/api';
import { LanguageSelector } from '@/components/LanguageSelector';
import { Logo, LogoMark } from '@/components/Logo';
import { ThemeSelector } from '@/components/ThemeToggle';
import { useAuth } from '@/context/AuthContext';
import { useClickOutside } from '@/hooks/useClickOutside';
import { useDebounce } from '@/hooks/useDebounce';
import { useT } from '@/i18n/I18nContext';
import { cn, hasRole, timeAgo, titleCase, truncate } from '@/lib/utils';
import { NAV_GROUPS, SEGMENT_LABELS } from './navigation';

/**
 * Left navigation. It follows the selected theme (light or dark) like the rest of the
 * app. When `collapsed` is true only the icons are shown (the label appears as a
 * tooltip on hover). A single arrow button on the sidebar's edge collapses / expands it.
 */
function Sidebar({
  onNavigate,
  collapsed = false,
  onToggleCollapse,
}: {
  onNavigate?: () => void;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}) {
  const { user } = useAuth();
  const t = useT();
  return (
    <div className="relative flex h-full flex-col border-r border-slate-200 bg-white text-slate-600">
      {onToggleCollapse && (
        <button
          type="button"
          onClick={onToggleCollapse}
          title={collapsed ? t('Expand sidebar') : t('Collapse sidebar')}
          aria-label={collapsed ? t('Expand sidebar') : t('Collapse sidebar')}
          aria-expanded={!collapsed}
          className="absolute -right-3 top-5 z-10 flex h-6 w-6 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 shadow-sm hover:bg-slate-100 hover:text-slate-900"
        >
          {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </button>
      )}
      <div className={cn('flex h-16 shrink-0 items-center', collapsed ? 'justify-center' : 'px-5')}>
        <Link to="/app/dashboard" onClick={onNavigate} aria-label={t('OBKDS home')}>
          {collapsed ? <LogoMark /> : <Logo />}
        </Link>
      </div>
      <nav className={cn('no-scrollbar flex-1 overflow-y-auto overflow-x-hidden py-4', collapsed ? 'space-y-3 px-2' : 'space-y-6 px-3')}>
        {NAV_GROUPS.map((group) => {
          const items = group.items.filter((i) => !i.minRole || hasRole(user?.role, i.minRole));
          if (!items.length) return null;
          return (
            <div key={group.title}>
              {collapsed ? (
                <div className="mx-2 border-t border-slate-200" aria-hidden />
              ) : (
                <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{t(group.title)}</p>
              )}
              <ul className="mt-2 space-y-0.5">
                {items.map((item) => (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      onClick={onNavigate}
                      title={collapsed ? t(item.label) : undefined}
                      aria-label={collapsed ? t(item.label) : undefined}
                      className={({ isActive }) =>
                        cn(
                          'flex items-center rounded-lg py-2 text-sm font-medium transition-colors',
                          collapsed ? 'justify-center px-0' : 'gap-3 px-3',
                          isActive ? 'bg-brand-600 text-white' : 'hover:bg-slate-100 hover:text-slate-900',
                        )
                      }
                    >
                      <item.icon className={cn('shrink-0', collapsed ? 'h-5 w-5' : 'h-4 w-4')} />
                      {!collapsed && <span className="truncate">{t(item.label)}</span>}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </nav>
      {/* Bottom of the sidebar: version. The theme selector lives in the top bar only. */}
      <div className={cn('shrink-0 border-t border-slate-200', collapsed ? 'px-2 py-3' : 'p-3')}>
        <p className={cn('text-[11px] text-slate-400', collapsed ? 'text-center' : 'px-1')}>
          {collapsed ? 'v1.0' : `OBKDS v1.0 · ${t(titleCase(user?.role ?? ''))}`}
        </p>
      </div>
    </div>
  );
}

function GlobalSearch() {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const debounced = useDebounce(q.trim(), 300);
  const navigate = useNavigate();
  const t = useT();
  const ref = useClickOutside(useCallback(() => setOpen(false), []));
  const { data, isFetching } = useQuery({
    queryKey: ['global-search', debounced],
    queryFn: () => api.search(debounced),
    enabled: debounced.length >= 2,
  });

  const go = (path: string) => {
    setOpen(false);
    setQ('');
    navigate(path);
  };
  const empty = data && !data.documents.length && !data.outdated.length && !data.conflicts.length;

  return (
    <div ref={ref} className="relative w-full max-w-md">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
      <input
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        placeholder={t('Search documents and findings…')}
        className="h-10 w-full rounded-lg border-0 bg-slate-100 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:ring-2 focus:ring-brand-500"
        aria-label={t('Global search')}
      />
      {open && debounced.length >= 2 && (
        <div className="absolute left-0 right-0 top-12 z-50 max-h-[70vh] overflow-y-auto rounded-xl border border-slate-200 bg-white p-2 shadow-xl">
          {isFetching && !data && <p className="px-3 py-2 text-sm text-slate-500">{t('Searching…')}</p>}
          {empty && <p className="px-3 py-2 text-sm text-slate-500">{t('No results for “{query}”.', { query: debounced })}</p>}
          {data && data.documents.length > 0 && (
            <div>
              <p className="px-3 py-1 text-[11px] font-semibold uppercase text-slate-400">{t('Documents')}</p>
              {data.documents.map((d) => (
                <button key={d.id} onClick={() => go(`/app/documents/${d.id}`)} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-slate-50">
                  <FileText className="h-4 w-4 text-brand-500" />
                  <span className="flex-1 truncate">{d.title}</span>
                  <span className="text-xs text-slate-400">{d.department}</span>
                </button>
              ))}
            </div>
          )}
          {data && data.outdated.length > 0 && (
            <div>
              <p className="px-3 py-1 text-[11px] font-semibold uppercase text-slate-400">{t('Outdated statements')}</p>
              {data.outdated.map((o) => (
                <button key={o.id} onClick={() => go('/app/outdated')} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-slate-50">
                  <TriangleAlert className="h-4 w-4 shrink-0 text-rose-500" />
                  <span className="truncate">{truncate(o.statement, 80)}</span>
                </button>
              ))}
            </div>
          )}
          {data && data.conflicts.length > 0 && (
            <div>
              <p className="px-3 py-1 text-[11px] font-semibold uppercase text-slate-400">{t('Conflicts')}</p>
              {data.conflicts.map((c) => (
                <button key={c.id} onClick={() => go('/app/conflicts')} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-slate-50">
                  <GitCompareArrows className="h-4 w-4 shrink-0 text-orange-500" />
                  <span className="truncate">
                    {c.document_a_title} ↔ {c.document_b_title}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function NotificationBell() {
  const [open, setOpen] = useState(false);
  const t = useT();
  const ref = useClickOutside(useCallback(() => setOpen(false), []));
  const qc = useQueryClient();
  const navigate = useNavigate();
  // Poll the unread count every 30 seconds so new findings show up without refresh.
  const { data: count } = useQuery({ queryKey: ['notifications', 'unread'], queryFn: api.notifications.unreadCount, refetchInterval: 30_000 });
  const { data: list } = useQuery({ queryKey: ['notifications', 'list'], queryFn: api.notifications.list, enabled: open });
  const markAll = useMutation({
    mutationFn: api.notifications.markAllRead,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  });
  const markOne = useMutation({
    mutationFn: api.notifications.markRead,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  });
  const unread = count?.count ?? 0;

  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen((v) => !v)} className="relative rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-700" aria-label={t('Notifications')}>
        <Bell className="h-5 w-5" />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 top-12 z-50 w-80 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl sm:w-96">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <p className="text-sm font-semibold text-slate-900">{t('Notifications')}</p>
            <button onClick={() => markAll.mutate()} className="text-xs font-medium text-brand-600 hover:text-brand-700" disabled={unread === 0}>
              {t('Mark all read')}
            </button>
          </div>
          <div className="max-h-96 overflow-y-auto">
            {!list && <p className="p-4 text-sm text-slate-500">{t('Loading…')}</p>}
            {list && list.length === 0 && <p className="p-4 text-sm text-slate-500">{t("You're all caught up.")}</p>}
            {list?.slice(0, 8).map((n) => (
              <button
                key={n.id}
                onClick={() => {
                  if (!n.is_read) markOne.mutate(n.id);
                  setOpen(false);
                  if (n.link) navigate(n.link);
                }}
                className={cn('flex w-full gap-3 border-b border-slate-50 px-4 py-3 text-left hover:bg-slate-50', !n.is_read && 'bg-brand-50/40')}
              >
                <span
                  className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', {
                    'bg-rose-500': n.type === 'critical',
                    'bg-amber-500': n.type === 'warning',
                    'bg-emerald-500': n.type === 'success',
                    'bg-sky-500': n.type === 'info',
                  })}
                />
                <span className="flex-1">
                  <span className="block text-sm font-medium text-slate-900">{n.title}</span>
                  <span className="block text-xs text-slate-500">{truncate(n.message, 90)}</span>
                  <span className="mt-1 block text-[11px] text-slate-400">{timeAgo(n.created_at)}</span>
                </span>
              </button>
            ))}
          </div>
          <Link to="/app/notifications" onClick={() => setOpen(false)} className="block border-t border-slate-100 px-4 py-2.5 text-center text-xs font-semibold text-brand-600 hover:bg-slate-50">
            {t('View all notifications')}
          </Link>
        </div>
      )}
    </div>
  );
}

function UserMenu() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const t = useT();
  const ref = useClickOutside(useCallback(() => setOpen(false), []));
  const navigate = useNavigate();
  const initials = (user?.full_name ?? '?')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen((v) => !v)} className="flex items-center gap-2 rounded-lg p-1 hover:bg-slate-100" aria-label={t('User menu')}>
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-brand-600 to-accent-500 text-xs font-bold text-white">{initials}</span>
        <span className="hidden text-left md:block">
          <span className="block text-sm font-medium leading-4 text-slate-900">{user?.full_name}</span>
          <span className="block text-xs text-slate-500">{t(titleCase(user?.role ?? ''))}</span>
        </span>
      </button>
      {open && (
        <div className="absolute right-0 top-12 z-50 w-56 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl">
          <div className="border-b border-slate-100 px-3 py-2">
            <p className="truncate text-sm font-medium text-slate-900">{user?.full_name}</p>
            <p className="truncate text-xs text-slate-500">{user?.email}</p>
          </div>
          <Link to="/app/settings" onClick={() => setOpen(false)} className="mt-1 flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-50">
            <UserIcon className="h-4 w-4" /> {t('Profile')}
          </Link>
          <Link to="/app/settings" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-50">
            <Settings className="h-4 w-4" /> {t('Settings')}
          </Link>
          <button
            onClick={() => {
              logout();
              navigate('/login');
            }}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-rose-600 hover:bg-rose-50"
          >
            <LogOut className="h-4 w-4" /> {t('Log out')}
          </button>
        </div>
      )}
    </div>
  );
}

function Breadcrumbs() {
  const { pathname } = useLocation();
  const t = useT();
  const parts = pathname.split('/').filter(Boolean).slice(1); // drop "app"
  return (
    <nav aria-label={t('Breadcrumb')} className="mb-4 flex items-center gap-1 text-xs text-slate-500">
      <Link to="/app/dashboard" className="hover:text-slate-700">
        {t('Home')}
      </Link>
      {parts.map((part, i) => {
        const to = `/app/${parts.slice(0, i + 1).join('/')}`;
        const label = SEGMENT_LABELS[part] ? t(SEGMENT_LABELS[part]) : /^\d+$/.test(part) ? `#${part}` : t(titleCase(part));
        const last = i === parts.length - 1;
        return (
          <span key={to} className="flex items-center gap-1">
            <ChevronRight className="h-3 w-3" />
            {last ? <span className="font-medium text-slate-700">{label}</span> : <Link to={to} className="hover:text-slate-700">{label}</Link>}
          </span>
        );
      })}
    </nav>
  );
}

const COLLAPSE_KEY = 'obkds-sidebar-collapsed';

function readCollapsed(): boolean {
  try {
    return localStorage.getItem(COLLAPSE_KEY) === '1';
  } catch {
    return false;
  }
}

export function AppLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const t = useT();
  // Desktop sidebar: expanded (icons + labels) or collapsed (icons only). Remembered across visits.
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const toggleCollapsed = () =>
    setCollapsed((c) => {
      try {
        localStorage.setItem(COLLAPSE_KEY, c ? '0' : '1');
      } catch {
        /* ignore */
      }
      return !c;
    });

  return (
    <div className="themed min-h-screen bg-slate-50 text-slate-900">
      {/* Desktop sidebar */}
      <aside className={cn('fixed inset-y-0 left-0 z-30 hidden transition-[width] duration-200 lg:block', collapsed ? 'w-[72px]' : 'w-64')}>
        <Sidebar collapsed={collapsed} onToggleCollapse={toggleCollapsed} />
      </aside>
      {/* Mobile sidebar (drawer) - always shows full labels */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/60" onClick={() => setMobileOpen(false)} />
          <aside className="relative h-full w-64">
            <Sidebar onNavigate={() => setMobileOpen(false)} />
            <button onClick={() => setMobileOpen(false)} className="absolute -right-10 top-4 rounded-md p-1 text-white" aria-label={t('Close menu')}>
              <X className="h-6 w-6" />
            </button>
          </aside>
        </div>
      )}
      <div className={cn('transition-[padding] duration-200', collapsed ? 'lg:pl-[72px]' : 'lg:pl-64')}>
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur sm:px-6">
          <button className="rounded-md p-2 text-slate-600 lg:hidden" onClick={() => setMobileOpen(true)} aria-label={t('Open menu')}>
            <Menu className="h-5 w-5" />
          </button>
          <GlobalSearch />
          <div className="ml-auto flex items-center gap-1">
            {/* the only theme control in the app: same Light | Dark selector as the login page and website header */}
            <ThemeSelector iconOnly className="mr-1" />
            <LanguageSelector />
            <NotificationBell />
            <UserMenu />
          </div>
        </header>
        <main className="px-4 py-6 sm:px-6 lg:px-8">
          <Breadcrumbs />
          <Outlet />
        </main>
      </div>
    </div>
  );
}
