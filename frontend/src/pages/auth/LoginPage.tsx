import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { Button, Input, PasswordInput } from '@/components/ui';
import { useT } from '@/i18n/I18nContext';
import { getRememberedEmail } from '@/lib/api';
import { translateMessage } from '@/lib/validation';
import { AuthShell } from './AuthShell';

export default function LoginPage() {
  const { login, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? '/app/dashboard';
  // If "Keep me signed in" was ticked last time, the email (never the password) is prefilled
  // and the box starts ticked. If it was not ticked, nothing is saved in the browser.
  const [email, setEmail] = useState(getRememberedEmail);
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(() => Boolean(getRememberedEmail()));
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const t = useT();

  if (user) return <Navigate to={from} replace />;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!email || !password) {
      setError('Please enter your email and password.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await login(email.trim(), password, rememberMe);
      navigate(from, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell
      title={t('Welcome back')}
      subtitle={
        <>
          {t('New to OBKDS?')}{' '}
          <Link to="/register" className="font-semibold text-brand-600 hover:text-brand-700">
            {t('Create an account')}
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <Input label={t('Email')} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
        <PasswordInput label={t('Password')} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
        <label className="flex cursor-pointer select-none items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={rememberMe}
            onChange={(e) => setRememberMe(e.target.checked)}
            className="h-4 w-4 shrink-0 cursor-pointer rounded border-slate-300 accent-brand-600"
          />
          {t('Keep me signed in on this device')}
        </label>
        {error && (
          <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">
            {translateMessage(t, error)}
          </p>
        )}
        <Button type="submit" className="w-full" size="lg" loading={loading}>
          {t('Log in')}
        </Button>
      </form>
      <div className="mt-6 rounded-lg border border-dashed border-slate-300 bg-slate-50 p-3 text-xs text-slate-600">
        <p className="font-semibold text-slate-700">{t('Demo accounts')}</p>
        <p className="mt-1">admin@obkds.com / Admin@123 · analyst@obkds.com / Analyst@123</p>
      </div>
    </AuthShell>
  );
}
