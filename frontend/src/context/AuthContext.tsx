// AuthContext keeps "who is logged in" in one place so any component can read it
// with useAuth(). The access token lives only in memory; after a page refresh or a
// browser restart the session is restored from the HttpOnly refresh cookie (see lib/api.ts).
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api } from '@/api';
import { getToken, hasSessionHint, refreshSession, SESSION_HINT_KEY, setRememberedEmail, setSessionHint, setToken } from '@/lib/api';
import { hasRole } from '@/lib/utils';
import type { Role, User } from '@/types';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string, rememberMe?: boolean) => Promise<User>;
  register: (data: { full_name: string; email: string; password: string; department?: string }) => Promise<User>;
  logout: () => void;
  refreshUser: () => Promise<void>;
  can: (minimum: Role) => boolean;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(() => Boolean(getToken()) || hasSessionHint());

  const refreshUser = useCallback(async () => {
    try {
      if (getToken()) setUser(await api.auth.me());
      // no token in memory (page refresh / browser restart): try the refresh cookie
      else if (hasSessionHint()) setUser((await refreshSession())?.user ?? null);
      else setUser(null);
    } catch {
      setToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  // On first load, restore the session if there is one.
  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  // Logging out in one tab logs out the other tabs too.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === SESSION_HINT_KEY && e.newValue === null) {
        setToken(null);
        setUser(null);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const login = useCallback(async (email: string, password: string, rememberMe = false) => {
    const res = await api.auth.login(email, password, rememberMe);
    setToken(res.access_token);
    // ticked: restored in any tab for 30 days; not ticked: this tab only
    setSessionHint(rememberMe ? 'remember' : 'tab');
    setRememberedEmail(rememberMe ? email : null);
    setUser(res.user);
    return res.user;
  }, []);

  const register = useCallback(
    async (data: { full_name: string; email: string; password: string; department?: string }) => {
      const res = await api.auth.register(data);
      setToken(res.access_token);
      setSessionHint('tab');
      setUser(res.user);
      return res.user;
    },
    [],
  );

  const logout = useCallback(() => {
    // revoke the refresh token on the server and delete the cookie
    api.auth.logout().catch(() => undefined);
    setToken(null);
    setSessionHint(false);
    setUser(null);
  }, []);

  const can = useCallback((minimum: Role) => hasRole(user?.role, minimum), [user]);

  const value = useMemo(
    () => ({ user, loading, login, register, logout, refreshUser, can }),
    [user, loading, login, register, logout, refreshUser, can],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
