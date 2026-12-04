import { Navigate, useLocation } from 'react-router-dom';
import type { ReactNode } from 'react';
import { useAuth } from '@/context/AuthContext';
import type { Role } from '@/types';
import { Spinner } from '@/components/ui/Spinner';
import { useT } from '@/i18n/I18nContext';
import { titleCase } from '@/lib/utils';

/**
 * Wraps private pages. Not logged in → redirect to /login (remembering where
 * the user wanted to go). Logged in but role too low → show "no access".
 */
export function ProtectedRoute({ children, minRole }: { children: ReactNode; minRole?: Role }) {
  const { user, loading, can } = useAuth();
  const location = useLocation();
  const t = useT();

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <Spinner label={t('Loading your workspace…')} />
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  if (minRole && !can(minRole)) {
    return (
      <div className="mx-auto max-w-md py-24 text-center">
        <h2 className="text-xl font-semibold text-slate-900">{t('Access restricted')}</h2>
        <p className="mt-2 text-sm text-slate-500">{t('Your role ({role}) does not have permission to view this page.', { role: t(titleCase(user.role)) })}</p>
      </div>
    );
  }
  return <>{children}</>;
}
