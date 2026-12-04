import { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api';
import { useAuth } from '@/context/AuthContext';
import { Button, Card, CardBody, CardHeader, ErrorState, Input, PageHeader, Spinner, toast } from '@/components/ui';
import { titleCase } from '@/lib/utils';
import { useT } from '@/i18n/I18nContext';
import type { AppSettings } from '@/types';

function ProfileCard() {
  const { user, refreshUser } = useAuth();
  const t = useT();
  const [fullName, setFullName] = useState(user?.full_name ?? '');
  const [department, setDepartment] = useState(user?.department ?? '');
  const save = useMutation({
    mutationFn: () => api.auth.updateMe({ full_name: fullName.trim(), department: department.trim() }),
    onSuccess: async () => {
      toast.success(t('Profile updated.'));
      await refreshUser();
    },
    onError: (e) => toast.fromError(e),
  });
  return (
    <Card>
      <CardHeader title={t('Profile')} description={`${user?.email} · ${t(titleCase(user?.role ?? ''))}`} />
      <CardBody>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (fullName.trim().length < 2) return toast.error(t('Name is too short.'));
            save.mutate();
          }}
          className="space-y-4"
        >
          <Input label={t('Full name')} value={fullName} onChange={(e) => setFullName(e.target.value)} />
          <Input label={t('Department')} value={department} onChange={(e) => setDepartment(e.target.value)} />
          <Button type="submit" loading={save.isPending}>
            {t('Save profile')}
          </Button>
        </form>
      </CardBody>
    </Card>
  );
}

function PasswordCard() {
  const t = useT();
  const [form, setForm] = useState({ current: '', next: '', confirm: '' });
  const [error, setError] = useState<string | null>(null);
  const change = useMutation({
    mutationFn: () => api.auth.changePassword(form.current, form.next),
    onSuccess: () => {
      toast.success(t('Password changed.'));
      setForm({ current: '', next: '', confirm: '' });
    },
    onError: (e) => setError(e instanceof Error ? e.message : t('Failed')),
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (form.next.length < 8) return setError(t('New password must be at least 8 characters.'));
    if (form.next !== form.confirm) return setError(t('Passwords do not match.'));
    setError(null);
    change.mutate();
  };
  return (
    <Card>
      <CardHeader title={t('Change password')} />
      <CardBody>
        <form onSubmit={submit} className="space-y-4">
          <Input label={t('Current password')} type="password" value={form.current} onChange={(e) => setForm({ ...form, current: e.target.value })} />
          <Input label={t('New password')} type="password" value={form.next} onChange={(e) => setForm({ ...form, next: e.target.value })} />
          <Input label={t('Confirm new password')} type="password" value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} />
          {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">{error}</p>}
          <Button type="submit" loading={change.isPending}>
            {t('Update password')}
          </Button>
        </form>
      </CardBody>
    </Card>
  );
}

function Toggle({ label, description, checked, onChange, disabled }: { label: string; description: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className="flex items-start justify-between gap-4 py-3">
      <span>
        <span className="block text-sm font-medium text-slate-900">{label}</span>
        <span className="block text-xs text-slate-500">{description}</span>
      </span>
      <input type="checkbox" className="mt-1 h-5 w-5 rounded border-slate-300 text-brand-600 focus:ring-brand-500" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

function AnalysisSettingsCard() {
  const { can } = useAuth();
  const isAdmin = can('admin');
  const t = useT();
  const qc = useQueryClient();
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['settings'], queryFn: api.settings.get });
  const [form, setForm] = useState<AppSettings | null>(null);
  useEffect(() => {
    if (data) setForm(data);
  }, [data]);
  const save = useMutation({
    mutationFn: (s: AppSettings) => api.settings.update(s),
    onSuccess: (s) => {
      toast.success(t('Analysis settings saved. Re-run analysis to apply them to existing documents.'));
      qc.setQueryData(['settings'], s);
    },
    onError: (e) => toast.fromError(e),
  });

  return (
    <Card className="lg:col-span-2">
      <CardHeader title={t('AI analysis settings')} description={isAdmin ? t('Tune how sensitive the detection engine is.') : t('Only administrators can change these settings.')} />
      <CardBody>
        {isLoading && <Spinner />}
        {error && <ErrorState error={error} onRetry={() => void refetch()} />}
        {form && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              save.mutate(form);
            }}
            className="space-y-5"
          >
            <div className="grid gap-5 md:grid-cols-3">
              <div>
                <label className="text-sm font-medium text-slate-700" htmlFor="sim">
                  {t('Similarity threshold:')} <b>{form.similarity_threshold.toFixed(2)}</b>
                </label>
                <input id="sim" type="range" min={0.3} max={0.95} step={0.01} value={form.similarity_threshold} disabled={!isAdmin} onChange={(e) => setForm({ ...form, similarity_threshold: Number(e.target.value) })} className="mt-2 w-full accent-brand-600" />
                <p className="text-xs text-slate-500">{t('How similar two sentences must be before they are compared.')}</p>
              </div>
              <div>
                <label className="text-sm font-medium text-slate-700" htmlFor="dup">
                  {t('Duplicate threshold:')} <b>{form.duplicate_threshold.toFixed(2)}</b>
                </label>
                <input id="dup" type="range" min={0.7} max={0.99} step={0.01} value={form.duplicate_threshold} disabled={!isAdmin} onChange={(e) => setForm({ ...form, duplicate_threshold: Number(e.target.value) })} className="mt-2 w-full accent-brand-600" />
                <p className="text-xs text-slate-500">{t('Above this, a passage counts as reused content.')}</p>
              </div>
              <Input
                label={t('Stale after (days)')}
                type="number"
                min={30}
                value={form.stale_after_days}
                disabled={!isAdmin}
                onChange={(e) => setForm({ ...form, stale_after_days: Number(e.target.value) })}
                hint={t('Documents older than this are flagged for review.')}
              />
            </div>
            <div className="divide-y divide-slate-100 border-t border-slate-100">
              <Toggle label={t('Analyse automatically after upload')} description={t('Run AI detection as soon as a document is added.')} checked={form.auto_analyze} disabled={!isAdmin} onChange={(v) => setForm({ ...form, auto_analyze: v })} />
              <Toggle label={t('Notify on critical findings')} description={t('Create notifications for high and critical severity findings.')} checked={form.notify_on_critical} disabled={!isAdmin} onChange={(v) => setForm({ ...form, notify_on_critical: v })} />
            </div>
            {isAdmin && (
              <Button type="submit" loading={save.isPending}>
                {t('Save settings')}
              </Button>
            )}
          </form>
        )}
      </CardBody>
    </Card>
  );
}

export default function SettingsPage() {
  const t = useT();
  return (
    <div>
      <PageHeader title={t('Settings')} description={t('Manage your profile, security and analysis preferences.')} />
      <div className="grid gap-6 lg:grid-cols-2">
        <ProfileCard />
        <PasswordCard />
        <AnalysisSettingsCard />
      </div>
    </div>
  );
}
