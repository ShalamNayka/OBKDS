import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, ClipboardCheck, Plus, Trash2, UserRound } from 'lucide-react';
import { api } from '@/api';
import { useAuth } from '@/context/AuthContext';
import { ActionFormModal } from '@/components/ActionFormModal';
import { Badge, Button, EmptyState, ErrorState, PageHeader, Select, SeverityBadge, Spinner, toast } from '@/components/ui';
import { useT } from '@/i18n/I18nContext';
import { cn, formatDate, titleCase } from '@/lib/utils';
import type { ActionStatus, CorrectiveAction } from '@/types';

const COLUMNS: { status: ActionStatus; label: string; tint: string }[] = [
  { status: 'pending', label: 'Pending', tint: 'bg-amber-500' },
  { status: 'in_progress', label: 'In progress', tint: 'bg-sky-500' },
  { status: 'completed', label: 'Completed', tint: 'bg-emerald-500' },
];

function isOverdue(a: CorrectiveAction): boolean {
  return Boolean(a.due_date && a.status !== 'completed' && new Date(a.due_date) < new Date(new Date().toDateString()));
}

export default function ActionsPage() {
  const { can } = useAuth();
  const t = useT();
  const qc = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['actions'], queryFn: () => api.actions.list() });
  const { data: users } = useQuery({ queryKey: ['users'], queryFn: api.users.list });

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['actions'] });
    void qc.invalidateQueries({ queryKey: ['dashboard'] });
  };
  const update = useMutation({
    mutationFn: ({ id, data: body }: { id: number; data: Parameters<typeof api.actions.update>[1] }) => api.actions.update(id, body),
    onSuccess: refresh,
    onError: (e) => toast.fromError(e),
  });
  const remove = useMutation({
    mutationFn: api.actions.remove,
    onSuccess: () => {
      toast.success(t('Action deleted.'));
      refresh();
    },
    onError: (e) => toast.fromError(e),
  });

  const editable = can('analyst');

  return (
    <div>
      <PageHeader
        title={t('Corrective Actions')}
        description={t('Tasks to fix outdated and conflicting knowledge, assigned to the right owners.')}
        actions={
          editable && (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" /> {t('New action')}
            </Button>
          )
        }
      />
      {isLoading && <Spinner />}
      {error && <ErrorState error={error} onRetry={() => void refetch()} />}
      {data && data.length === 0 && (
        <EmptyState icon={ClipboardCheck} title={t('No corrective actions')} description={t('Actions are created automatically for high-severity findings, or you can create one manually.')} />
      )}
      {data && data.length > 0 && (
        <div className="grid gap-4 lg:grid-cols-3">
          {COLUMNS.map((col) => {
            const items = data.filter((a) => a.status === col.status);
            return (
              <section key={col.status} className="rounded-xl bg-slate-100/70 p-3" aria-label={t(col.label)}>
                <header className="mb-3 flex items-center gap-2 px-1">
                  <span className={cn('h-2 w-2 rounded-full', col.tint)} />
                  <h2 className="text-sm font-semibold text-slate-700">{t(col.label)}</h2>
                  <span className="rounded-full bg-white px-2 text-xs text-slate-500">{items.length}</span>
                </header>
                <div className="space-y-3">
                  {items.length === 0 && <p className="px-1 py-6 text-center text-xs text-slate-400">{t('Nothing here')}</p>}
                  {items.map((a) => (
                    <article key={a.id} className="rounded-lg border border-slate-200 bg-white p-4 shadow-card">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-semibold text-slate-900">{a.title}</h3>
                        <SeverityBadge severity={a.priority} />
                      </div>
                      {a.description && <p className="mt-2 line-clamp-4 whitespace-pre-line text-xs text-slate-600">{a.description}</p>}
                      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <Badge tone="gray">{t(titleCase(a.source_type))}</Badge>
                        {a.document_id && (
                          <Link to={`/app/documents/${a.document_id}`} className="truncate text-brand-700 hover:underline">
                            {a.document_title}
                          </Link>
                        )}
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                        <span className="flex items-center gap-1">
                          <UserRound className="h-3.5 w-3.5" /> {a.assigned_to?.full_name ?? t('Unassigned')}
                        </span>
                        {a.due_date && (
                          <span className={cn('flex items-center gap-1', isOverdue(a) && 'font-semibold text-rose-600')}>
                            <CalendarDays className="h-3.5 w-3.5" /> {formatDate(a.due_date)}
                            {isOverdue(a) && ` (${t('overdue')})`}
                          </span>
                        )}
                      </div>
                      {editable && (
                        <div className="mt-3 grid grid-cols-[1fr,1fr,auto] gap-2 border-t border-slate-100 pt-3">
                          <Select
                            aria-label={t('Status')}
                            value={a.status}
                            onChange={(e) => update.mutate({ id: a.id, data: { status: e.target.value as ActionStatus } })}
                            options={COLUMNS.map((c) => ({ value: c.status, label: t(c.label) }))}
                            className="h-8 py-1 text-xs"
                          />
                          <Select
                            aria-label={t('Assignee')}
                            value={a.assigned_to ? String(a.assigned_to.id) : ''}
                            onChange={(e) => update.mutate({ id: a.id, data: { assigned_to_id: e.target.value ? Number(e.target.value) : null } })}
                            placeholder="Unassigned"
                            options={(users ?? []).map((u) => ({ value: String(u.id), label: u.full_name }))}
                            className="h-8 py-1 text-xs"
                          />
                          <button
                            onClick={() => window.confirm(t('Delete this action?')) && remove.mutate(a.id)}
                            className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            aria-label={t('Delete action')}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
      <ActionFormModal open={createOpen} onClose={() => setCreateOpen(false)} />
    </div>
  );
}
