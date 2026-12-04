import { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api';
import { Button, Input, Modal, Select, Textarea, toast } from '@/components/ui';
import { useT } from '@/i18n/I18nContext';
import { titleCase } from '@/lib/utils';
import type { Severity } from '@/types';

export interface ActionDraft {
  title: string;
  description: string;
  document_id?: number | null;
  priority?: Severity;
}

/** Modal to create a corrective action (optionally pre-filled from a finding). */
export function ActionFormModal({ open, onClose, draft }: { open: boolean; onClose: () => void; draft?: ActionDraft }) {
  const qc = useQueryClient();
  const t = useT();
  const { data: users } = useQuery({ queryKey: ['users'], queryFn: api.users.list, enabled: open });
  const [form, setForm] = useState({ title: '', description: '', priority: 'medium' as Severity, assigned_to_id: '', due_date: '' });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setForm({
        title: draft?.title ?? '',
        description: draft?.description ?? '',
        priority: draft?.priority ?? 'medium',
        assigned_to_id: '',
        due_date: '',
      });
      setError(null);
    }
  }, [open, draft]);

  const create = useMutation({
    mutationFn: () =>
      api.actions.create({
        title: form.title.trim(),
        description: form.description.trim(),
        priority: form.priority,
        document_id: draft?.document_id ?? null,
        assigned_to_id: form.assigned_to_id ? Number(form.assigned_to_id) : null,
        due_date: form.due_date || null,
      }),
    onSuccess: () => {
      toast.success(t('Corrective action created.'));
      void qc.invalidateQueries({ queryKey: ['actions'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
      onClose();
    },
    onError: (e) => setError(e instanceof Error ? e.message : t('Failed')),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (form.title.trim().length < 3) return setError(t('Title must be at least 3 characters.'));
    create.mutate();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('New corrective action')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('Cancel')}
          </Button>
          <Button type="submit" form="action-form" loading={create.isPending}>
            {t('Create action')}
          </Button>
        </>
      }
    >
      <form id="action-form" onSubmit={submit} className="space-y-4">
        <Input label={t('Title')} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
        <Textarea label={t('Description')} rows={4} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        <div className="grid gap-4 sm:grid-cols-3">
          <Select
            label={t('Priority')}
            value={form.priority}
            onChange={(e) => setForm({ ...form, priority: e.target.value as Severity })}
            options={['low', 'medium', 'high', 'critical'].map((p) => ({ value: p, label: t(titleCase(p)) }))}
          />
          <Select
            label={t('Assignee')}
            value={form.assigned_to_id}
            onChange={(e) => setForm({ ...form, assigned_to_id: e.target.value })}
            placeholder="Unassigned"
            options={(users ?? []).filter((u) => u.is_active).map((u) => ({ value: String(u.id), label: u.full_name }))}
          />
          <Input label={t('Due date')} type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} />
        </div>
        {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">{error}</p>}
      </form>
    </Modal>
  );
}
