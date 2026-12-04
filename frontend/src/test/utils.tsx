import type { ReactElement, ReactNode } from 'react';
import { render } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { vi } from 'vitest';
import { AuthProvider } from '@/context/AuthContext';
import { ThemeProvider } from '@/context/ThemeContext';
import { I18nProvider } from '@/i18n/I18nContext';
import type { User } from '@/types';

export const testUser: User = {
  id: 1,
  email: 'admin@obkds.com',
  full_name: 'Ada Admin',
  role: 'admin',
  department: 'IT',
  is_active: true,
  created_at: '2026-01-01T00:00:00Z',
  last_login: null,
};

type Handler = (url: string, init?: RequestInit) => unknown;

/** Replaces global fetch with a router of URL-substring → JSON response. */
export function mockFetch(routes: Record<string, Handler | unknown>) {
  const fn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.toString();
    const key = Object.keys(routes)
      .sort((a, b) => b.length - a.length)
      .find((k) => url.includes(k));
    if (!key) return new Response(JSON.stringify({ detail: `No mock for ${url}` }), { status: 404 });
    const value = routes[key];
    const body = typeof value === 'function' ? (value as Handler)(url, init) : value;
    if (body instanceof Response) return body;
    return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
  });
  vi.stubGlobal('fetch', fn);
  return fn;
}

export function renderWithProviders(ui: ReactElement, { route = '/', path = '*' }: { route?: string; path?: string } = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <I18nProvider>
          <MemoryRouter initialEntries={[route]}>
            <AuthProvider>{children}</AuthProvider>
          </MemoryRouter>
        </I18nProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
  return render(
    <Routes>
      <Route path={path} element={ui} />
      <Route path="/login" element={<p>Login page</p>} />
    </Routes>,
    { wrapper: Wrapper },
  );
}
