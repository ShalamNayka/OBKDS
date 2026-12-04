import { describe, expect, it, vi } from 'vitest';
import { ApiError, buildUrl, getToken, parseErrorDetail, request, SESSION_HINT_KEY, setToken, TOKEN_KEY } from './api';

describe('parseErrorDetail', () => {
  it('returns a string detail as-is', () => {
    expect(parseErrorDetail({ detail: 'Invalid credentials' }, 'x')).toBe('Invalid credentials');
  });

  it('joins FastAPI validation errors with field names', () => {
    const body = { detail: [{ loc: ['body', 'email'], msg: 'value is not a valid email', type: 'value_error' }, { loc: ['body', 'password'], msg: 'too short' }] };
    expect(parseErrorDetail(body, 'x')).toBe('email: value is not a valid email; password: too short');
  });

  it('falls back when body has no detail', () => {
    expect(parseErrorDetail(null, 'fallback')).toBe('fallback');
    expect(parseErrorDetail({ foo: 1 }, 'fallback')).toBe('fallback');
  });
});

describe('buildUrl', () => {
  it('prefixes /api and drops empty query values', () => {
    expect(buildUrl('/documents', { search: 'refund', department: '', page: 2, x: undefined })).toBe('/api/documents?search=refund&page=2');
  });
});

describe('request', () => {
  it('sends the bearer token and parses JSON', async () => {
    setToken('abc');
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const res = await request<{ ok: boolean }>('/health');
    expect(res.ok).toBe(true);
    const init = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer abc');
  });

  it('throws ApiError with the backend message', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ detail: 'Document not found' }), { status: 404 })));
    await expect(request('/documents/9')).rejects.toMatchObject({ name: 'ApiError', status: 404, message: 'Document not found' });
  });

  it('clears the token and goes to login on 401 when the session cannot be refreshed', async () => {
    setToken('expired');
    localStorage.setItem(SESSION_HINT_KEY, '1');
    const assign = vi.fn();
    vi.stubGlobal('location', { ...window.location, pathname: '/app/dashboard', assign });
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ detail: 'Not authenticated' }), { status: 401 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(request('/auth/me')).rejects.toBeInstanceOf(ApiError);
    expect(String((fetchMock.mock.calls[1] as unknown as [string])[0])).toBe('/api/auth/refresh');
    expect(getToken()).toBeNull();
    expect(localStorage.getItem(SESSION_HINT_KEY)).toBeNull();
    expect(assign).toHaveBeenCalledWith('/login');
    vi.unstubAllGlobals();
  });

  it('silently refreshes an expired access token and retries the request', async () => {
    setToken('expired');
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === '/api/auth/refresh') {
        expect(init?.credentials).toBe('same-origin'); // sends the HttpOnly cookie
        return new Response(JSON.stringify({ access_token: 'fresh', user: { id: 1 } }), { status: 200 });
      }
      const auth = (init?.headers as Record<string, string>).Authorization;
      return auth === 'Bearer fresh'
        ? new Response(JSON.stringify({ ok: true }), { status: 200 })
        : new Response(JSON.stringify({ detail: 'Invalid or expired token' }), { status: 401 });
    });
    vi.stubGlobal('fetch', fetchMock);
    await expect(request<{ ok: boolean }>('/documents')).resolves.toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(getToken()).toBe('fresh');
  });

  it('never stores the access token in localStorage', () => {
    setToken('abc');
    expect(getToken()).toBe('abc');
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
    expect(Object.values({ ...localStorage })).not.toContain('abc');
  });

  it('does not try to refresh when the login itself fails', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ detail: 'Incorrect email or password' }), { status: 401 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(request('/auth/login', { method: 'POST', body: {} })).rejects.toMatchObject({ status: 401 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('reports network failures clearly', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))));
    await expect(request('/health')).rejects.toMatchObject({ status: 0 });
  });
});
