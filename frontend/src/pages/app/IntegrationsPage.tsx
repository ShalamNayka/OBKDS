import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, Globe, Pause, Play, Plug, Plus, RefreshCw, Trash2, Webhook } from 'lucide-react';
import { api } from '@/api';
import { useAuth } from '@/context/AuthContext';
import { Button, Card, EmptyState, ErrorState, Input, Modal, PageHeader, Select, Spinner, StatusBadge, toast } from '@/components/ui';
import { useT } from '@/i18n/I18nContext';
import { formatDateTime } from '@/lib/utils';
import type { Integration } from '@/types';
import { CATEGORIES, DEPARTMENTS, toOptions } from './documentOptions';

function curlExample(i: Integration): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173';
  return `curl -X POST ${origin}/api/integrations/${i.id}/push \\
  -H "Content-Type: application/json" \\
  -H "X-Integration-Key: ${i.api_key ?? '<api_key>'}" \\
  -d '{"title": "Refund Policy 2026", "content": "Refunds are accepted within 10 days.", "effective_date": "2026-01-01"}'`;
}

function CreateModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const t = useT();
  const [form, setForm] = useState({ name: '', type: 'web_url' as Integration['type'], url: '', department: 'Operations', category: 'Policy' });
  const [error, setError] = useState<string | null>(null);
  const create = useMutation({
    mutationFn: () =>
      api.integrations.create({
        name: form.name.trim(),
        type: form.type,
        config: form.type === 'web_url' ? { url: form.url.trim() } : {},
        department: form.department,
        category: form.category,
      }),
    onSuccess: () => {
      toast.success(t('Integration created.'));
      void qc.invalidateQueries({ queryKey: ['integrations'] });
      setForm({ name: '', type: 'web_url', url: '', department: 'Operations', category: 'Policy' });
      onClose();
    },
    onError: (e) => setError(e instanceof Error ? e.message : t('Failed')),
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (form.name.trim().length < 2) return setError(t('Name is required.'));
    if (form.type === 'web_url' && !/^https?:\/\/.+/i.test(form.url.trim())) return setError(t('Enter a valid http(s) URL.'));
    setError(null);
    create.mutate();
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('New integration')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('Cancel')}
          </Button>
          <Button type="submit" form="integration-form" loading={create.isPending}>
            {t('Create')}
          </Button>
        </>
      }
    >
      <form id="integration-form" onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          {(
            [
              ['web_url', Globe, t('Web page'), t('Fetch and analyse a public URL')],
              ['api_push', Webhook, t('API push'), t('Other systems send content to OBKDS')],
            ] as const
          ).map(([value, Icon, label, desc]) => (
            <button
              type="button"
              key={value}
              onClick={() => setForm({ ...form, type: value })}
              className={`rounded-xl border p-4 text-left ${form.type === value ? 'border-brand-500 bg-brand-50 ring-1 ring-brand-500' : 'border-slate-200 hover:bg-slate-50'}`}
            >
              <Icon className="h-5 w-5 text-brand-600" />
              <p className="mt-2 text-sm font-semibold text-slate-900">{label}</p>
              <p className="text-xs text-slate-500">{desc}</p>
            </button>
          ))}
        </div>
        <Input label={t('Name')} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder={t('e.g. Public refund policy page')} />
        {form.type === 'web_url' && <Input label="URL" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} placeholder="https://example.com/policy" />}
        <div className="grid gap-4 sm:grid-cols-2">
          <Select label={t('Department')} value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} options={toOptions(DEPARTMENTS)} />
          <Select label={t('Category')} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} options={toOptions(CATEGORIES)} />
        </div>
        {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">{error}</p>}
      </form>
    </Modal>
  );
}

export default function IntegrationsPage() {
  const { can } = useAuth();
  const qc = useQueryClient();
  const t = useT();
  const [createOpen, setCreateOpen] = useState(false);
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['integrations'], queryFn: api.integrations.list });
  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ['integrations'] });
    void qc.invalidateQueries({ queryKey: ['documents'] });
  };
  const sync = useMutation({
    mutationFn: api.integrations.sync,
    onSuccess: (i) => {
      if (i.status === 'error') toast.error(t('Sync failed: {error}', { error: i.last_error ?? t('unknown error') }));
      else toast.success(t('Synced "{name}".', { name: i.name }));
      invalidate();
    },
    onError: (e) => toast.fromError(e),
  });
  const setStatus = useMutation({
    mutationFn: ({ id, status }: { id: number; status: Integration['status'] }) => api.integrations.setStatus(id, status),
    onSuccess: invalidate,
    onError: (e) => toast.fromError(e),
  });
  const remove = useMutation({
    mutationFn: api.integrations.remove,
    onSuccess: () => {
      toast.success(t('Integration deleted.'));
      invalidate();
    },
    onError: (e) => toast.fromError(e),
  });

  const copy = (text: string) => {
    void navigator.clipboard?.writeText(text);
    toast.info(t('Copied to clipboard.'));
  };

  return (
    <div>
      <PageHeader
        title={t('Integrations')}
        description={t('Bring knowledge in automatically from web pages or external systems.')}
        actions={
          can('manager') && (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" /> {t('New integration')}
            </Button>
          )
        }
      />
      {isLoading && <Spinner />}
      {error && <ErrorState error={error} onRetry={() => void refetch()} />}
      {data && data.length === 0 && (
        <Card>
          <EmptyState icon={Plug} title={t('No integrations yet')} description={t('Connect a web page or create an API push endpoint for another system.')} />
        </Card>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        {data?.map((i) => (
          <Card key={i.id} className="p-5">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
                {i.type === 'web_url' ? <Globe className="h-5 w-5" /> : <Webhook className="h-5 w-5" />}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-semibold text-slate-900">{i.name}</h3>
                  <StatusBadge status={i.status} />
                </div>
                <p className="truncate text-xs text-slate-500">{i.type === 'web_url' ? i.config.url : t('API push endpoint')} · {i.department} · {i.category}</p>
              </div>
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
              <div>
                <dt className="text-slate-500">{t('Last sync')}</dt>
                <dd className="font-medium text-slate-800">{formatDateTime(i.last_sync_at)}</dd>
              </div>
              <div>
                <dt className="text-slate-500">{t('Documents synced')}</dt>
                <dd className="font-medium text-slate-800">{i.documents_synced}</dd>
              </div>
            </dl>
            {i.last_error && <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{i.last_error}</p>}
            {i.type === 'api_push' && i.api_key && (
              <div className="mt-4 space-y-2">
                <div className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2">
                  <code className="flex-1 truncate text-xs text-slate-700">{i.api_key}</code>
                  <button onClick={() => copy(i.api_key ?? '')} aria-label={t('Copy API key')} className="text-slate-400 hover:text-slate-600">
                    <Copy className="h-4 w-4" />
                  </button>
                </div>
                <div className="relative">
                  <pre className="overflow-x-auto rounded-lg bg-[#0f172a] p-3 text-[11px] leading-5 text-[#f1f5f9]">{curlExample(i)}</pre>
                  <button onClick={() => copy(curlExample(i))} aria-label={t('Copy curl example')} className="absolute right-2 top-2 text-slate-400 hover:text-white">
                    <Copy className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}
            {can('manager') && (
              <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
                {i.type === 'web_url' && (
                  <Button size="sm" onClick={() => sync.mutate(i.id)} loading={sync.isPending && sync.variables === i.id} disabled={i.status === 'paused'}>
                    <RefreshCw className="h-3.5 w-3.5" /> {t('Sync now')}
                  </Button>
                )}
                {i.status === 'paused' ? (
                  <Button size="sm" variant="secondary" onClick={() => setStatus.mutate({ id: i.id, status: 'active' })}>
                    <Play className="h-3.5 w-3.5" /> {t('Resume')}
                  </Button>
                ) : (
                  <Button size="sm" variant="secondary" onClick={() => setStatus.mutate({ id: i.id, status: 'paused' })}>
                    <Pause className="h-3.5 w-3.5" /> {t('Pause')}
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  className="ml-auto text-rose-600 hover:bg-rose-50"
                  onClick={() => window.confirm(t('Delete integration "{name}"?', { name: i.name })) && remove.mutate(i.id)}
                >
                  <Trash2 className="h-3.5 w-3.5" /> {t('Delete')}
                </Button>
              </div>
            )}
          </Card>
        ))}
      </div>
      <CreateModal open={createOpen} onClose={() => setCreateOpen(false)} />
    </div>
  );
}
