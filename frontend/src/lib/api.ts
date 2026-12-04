// A tiny wrapper around the browser's fetch() used by every API call.
// It (1) adds the JWT token, (2) converts JSON, and (3) turns backend errors
// into a single ApiError type that the UI can show to the user.
//
// Sessions ("Keep me signed in on this device"):
// - The short-lived access token (15 min) is kept ONLY in memory, never in localStorage.
// - The long-lived refresh token is an HttpOnly cookie that JavaScript cannot read. When the
//   access token expires (401), or after a page refresh, POST /api/auth/refresh silently gets
//   a new one. The cookie lasts 30 days if "Keep me signed in" was ticked; otherwise it is
//   deleted when the browser closes (and is valid for 12 hours at most).
import type { User } from '@/types';

/** Old versions kept the JWT here. It is removed on load and no longer used. */
export const TOKEN_KEY = 'obkds_token';
/** Non-secret flag ("1") saying "there may be a sign-in cookie", so anonymous visitors do not
 *  call /auth/refresh on every page load. It never contains a token.
 *  - "Keep me signed in" ticked   -> stored in localStorage: every tab, survives restarts (30 days)
 *  - not ticked                    -> stored in sessionStorage: only this tab; closing the tab
 *                                     (or opening the app in a new tab/window) signs you out */
export const SESSION_HINT_KEY = 'obkds_session';
/** Email remembered on the login page when "Keep me signed in" was ticked (never the password). */
export const REMEMBERED_EMAIL_KEY = 'obkds_remembered_email';

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

interface ValidationIssue {
  loc?: (string | number)[];
  msg?: string;
}

/** Turns FastAPI's `{detail: ...}` body into a human readable message. */
export function parseErrorDetail(body: unknown, fallback: string): string {
  if (body && typeof body === 'object' && 'detail' in body) {
    const detail = (body as { detail: unknown }).detail;
    if (typeof detail === 'string') return detail;
    if (Array.isArray(detail)) {
      const messages = (detail as ValidationIssue[]).map((issue) => {
        const field = issue.loc ? issue.loc.filter((p) => p !== 'body').join('.') : '';
        return field ? `${field}: ${issue.msg ?? 'invalid'}` : (issue.msg ?? 'invalid');
      });
      if (messages.length) return messages.join('; ');
    }
  }
  return fallback;
}

let accessToken: string | null = null;

try {
  localStorage.removeItem(TOKEN_KEY); // clean up the token stored by older versions
} catch {
  /* storage unavailable — ignore */
}

export function getToken(): string | null {
  return accessToken;
}

export function setToken(token: string | null): void {
  accessToken = token;
}

export function hasSessionHint(): boolean {
  try {
    return localStorage.getItem(SESSION_HINT_KEY) === '1' || sessionStorage.getItem(SESSION_HINT_KEY) === '1';
  } catch {
    return false;
  }
}

/** "remember" = kept signed in on this device, "tab" = this browser tab only, false = signed out. */
export function setSessionHint(mode: 'remember' | 'tab' | false): void {
  try {
    localStorage.removeItem(SESSION_HINT_KEY);
    sessionStorage.removeItem(SESSION_HINT_KEY);
    if (mode === 'remember') localStorage.setItem(SESSION_HINT_KEY, '1');
    if (mode === 'tab') sessionStorage.setItem(SESSION_HINT_KEY, '1');
  } catch {
    /* storage unavailable — ignore */
  }
}

export function getRememberedEmail(): string {
  try {
    return localStorage.getItem(REMEMBERED_EMAIL_KEY) ?? '';
  } catch {
    return '';
  }
}

export function setRememberedEmail(email: string | null): void {
  try {
    if (email) localStorage.setItem(REMEMBERED_EMAIL_KEY, email);
    else localStorage.removeItem(REMEMBERED_EMAIL_KEY);
  } catch {
    /* storage unavailable — ignore */
  }
}

export interface SessionResponse {
  access_token: string;
  user: User;
}

let refreshing: Promise<SessionResponse | null> | null = null;

/**
 * Uses the HttpOnly refresh cookie to get a new access token. Several requests that fail at the
 * same time share one refresh call. Returns null when there is no valid session.
 */
export function refreshSession(): Promise<SessionResponse | null> {
  if (!refreshing) {
    refreshing = (async () => {
      try {
        const res = await fetch('/api/auth/refresh', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { Accept: 'application/json' },
        });
        if (!res.ok) {
          setToken(null);
          setSessionHint(false);
          return null;
        }
        const data = (await res.json()) as SessionResponse;
        setToken(data.access_token);
        return data;
      } catch {
        return null; // server unreachable: keep the hint and try again later
      } finally {
        refreshing = null;
      }
    })();
  }
  return refreshing;
}

/** fetch() with the access token. On a 401 it refreshes the session once and retries. */
async function authFetch(url: string, init: RequestInit, headers: Record<string, string>, retry: boolean): Promise<Response> {
  const send = (token: string | null) =>
    fetch(url, {
      ...init,
      credentials: 'same-origin',
      headers: token ? { ...headers, Authorization: `Bearer ${token}` } : headers,
    });
  const token = getToken();
  const response = await send(token);
  if (response.status !== 401 || !token || !retry) return response;

  const session = await refreshSession();
  if (session) return send(session.access_token);
  // No valid session any more: go to the login page.
  setToken(null);
  setSessionHint(false);
  if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/login')) {
    window.location.assign('/login');
  }
  return response;
}

// login / register / logout must never trigger a silent refresh
const NO_REFRESH = ['/auth/login', '/auth/register', '/auth/refresh', '/auth/logout'];

type Query = Record<string, string | number | boolean | null | undefined>;

export function buildUrl(path: string, query?: Query): string {
  const url = path.startsWith('/api') ? path : `/api${path}`;
  if (!query) return url;
  const params = new URLSearchParams();
  Object.entries(query).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') params.set(key, String(value));
  });
  const qs = params.toString();
  return qs ? `${url}?${qs}` : url;
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: Query;
  headers?: Record<string, string>;
}

export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, query, headers = {} } = options;
  const finalHeaders: Record<string, string> = { Accept: 'application/json', ...headers };

  let payload: BodyInit | undefined;
  if (body instanceof FormData) {
    payload = body; // the browser sets the multipart boundary itself
  } else if (body !== undefined) {
    finalHeaders['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }

  let response: Response;
  try {
    const retry = !NO_REFRESH.some((p) => path.startsWith(p) || path.startsWith(`/api${p}`));
    response = await authFetch(buildUrl(path, query), { method, body: payload }, finalHeaders, retry);
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Is the backend running?');
  }

  if (!response.ok) {
    let data: unknown = null;
    try {
      data = await response.json();
    } catch {
      /* non-JSON error */
    }
    throw new ApiError(response.status, parseErrorDetail(data, `Request failed (${response.status})`));
  }

  if (response.status === 204) return undefined as T;
  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

/** Downloads a protected file (needs the token, so a plain <a href> won't work). */
export async function downloadFile(path: string, fallbackName: string): Promise<void> {
  const response = await authFetch(buildUrl(path), {}, {}, true);
  if (!response.ok) throw new ApiError(response.status, 'Download failed');
  const disposition = response.headers.get('Content-Disposition') ?? '';
  const match = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposition);
  const name = match?.[1] ? decodeURIComponent(match[1]) : fallbackName;
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}
