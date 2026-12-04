import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { Button, Input, PasswordInput } from '@/components/ui';
import { LIMITS } from '@/lib/validation';
import { useFormValidation } from '@/lib/useFormValidation';
import { validateRegister, type RegisterForm } from './registerValidation';
import { useT } from '@/i18n/I18nContext';
import { translateMessage } from '@/lib/validation';
import { AuthShell } from './AuthShell';

export default function RegisterPage() {
  const { register, user } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState<RegisterForm>({ full_name: '', email: '', department: '', password: '', confirm: '' });
  const { errors, onChange, onBlur, validateAll } = useFormValidation(validateRegister);
  const [serverError, setServerError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const t = useT();

  if (user) return <Navigate to="/app/dashboard" replace />;

  const set = (k: keyof RegisterForm) => (e: { target: { value: string } }) => {
    const next = { ...form, [k]: e.target.value };
    setForm(next);
    onChange(next);
  };
  const blur = (k: keyof RegisterForm) => () => onBlur(k, form);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!validateAll(form)) return;
    setLoading(true);
    setServerError(null);
    try {
      await register({
        full_name: form.full_name,
        email: form.email,
        password: form.password,
        department: form.department.trim() || undefined,
      });
      navigate('/app/dashboard', { replace: true });
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell
      title={t('Create your account')}
      subtitle={
        <>
          {t('Already have an account?')}{' '}
          <Link to="/login" className="font-semibold text-brand-600 hover:text-brand-700">
            {t('Log in')}
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <Input label={t('Full name')} value={form.full_name} onChange={set('full_name')} onBlur={blur('full_name')} error={errors.full_name} maxLength={LIMITS.name.max} />
        <Input label={t('Work email')} type="email" value={form.email} onChange={set('email')} onBlur={blur('email')} error={errors.email} />
        <Input label={t('Department (optional)')} value={form.department} onChange={set('department')} />
        <div className="grid gap-4 sm:grid-cols-2">
          <PasswordInput label={t('Password')} autoComplete="new-password" value={form.password} onChange={set('password')} onBlur={blur('password')} error={errors.password} maxLength={LIMITS.password.max} />
          <PasswordInput label={t('Confirm password')} autoComplete="new-password" value={form.confirm} onChange={set('confirm')} onBlur={blur('confirm')} error={errors.confirm} />
        </div>
        {serverError && (
          <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">
            {translateMessage(t, serverError)}
          </p>
        )}
        <Button type="submit" className="w-full" size="lg" loading={loading}>
          {t('Create account')}
        </Button>
      </form>
    </AuthShell>
  );
}
