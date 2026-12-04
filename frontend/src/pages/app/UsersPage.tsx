import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Inbox, Plus, Trash2, Users } from 'lucide-react';
import { api } from '@/api';
import { useAuth } from '@/context/AuthContext';
import { usePagination } from '@/hooks/usePagination';
import { Badge, Button, Card, EmptyState, ErrorState, Input, Modal, PageHeader, Pagination, Select, Spinner, TBody, THead, Table, Td, Th, Tr, toast } from '@/components/ui';
import { formatDate, formatDateTime } from '@/lib/utils';
import { validateEmail, validateName, validatePassword } from '@/lib/validation';
import { useT } from '@/i18n/I18nContext';
import type { Role } from '@/types';

const ROLES: { value: Role; label: string }[] = [
  { value: 'admin', label: 'Admin' },
  { value: 'manager', label: 'Manager' },
  { value: 'analyst', label: 'Analyst' },
  { value: 'viewer', label: 'Viewer' },
];

function CreateUserModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const t = useT();
  const [form, setForm] = useState({ full_name: '', email: '', password: '', role: 'analyst' as Role, department: '' });
  const [error, setError] = useState<string | null>(null);
  const create = useMutation({
    mutationFn: () => api.users.create({ ...form, department: form.department || undefined }),
    onSuccess: () => {
      toast.success(t('User created.'));
      void qc.invalidateQueries({ queryKey: ['users'] });
      setForm({ full_name: '', email: '', password: '', role: 'analyst', department: '' });
      onClose();
    },
    onError: (e) => setError(e instanceof Error ? e.message : t('Failed')),
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    // same rules as Create Account (the backend's UserCreate inherits RegisterIn)
    const problem = validateName(form.full_name) ?? validateEmail(form.email) ?? validatePassword(form.password);
    if (problem) return setError(problem);
    setError(null);
    create.mutate();
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('Create user')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('Cancel')}
          </Button>
          <Button type="submit" form="user-form" loading={create.isPending}>
            {t('Create user')}
          </Button>
        </>
      }
    >
      <form id="user-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Input label={t('Full name')} value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
        <Input label={t('Email')} type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        <Input label={t('Temporary password')} type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
        <Select label={t('Role')} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })} options={ROLES.map((r) => ({ value: r.value, label: t(r.label) }))} />
        <div className="sm:col-span-2">
          <Input label={t('Department')} value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} />
        </div>
        {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700 sm:col-span-2" role="alert">{t(error)}</p>}
      </form>
    </Modal>
  );
}

export default function UsersPage() {
  const { user: me } = useAuth();
  const t = useT();
  const roleOptions = ROLES.map((r) => ({ value: r.value, label: t(r.label) }));
  const qc = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['users'], queryFn: api.users.list });
  const paging = usePagination(data, 'users', 10);
  const update = useMutation({
    mutationFn: ({ id, data: body }: { id: number; data: Parameters<typeof api.users.update>[1] }) => api.users.update(id, body),
    onSuccess: () => {
      toast.success(t('User updated.'));
      void qc.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (e) => toast.fromError(e),
  });
  const remove = useMutation({
    mutationFn: api.users.remove,
    onSuccess: () => {
      toast.success(t('User deleted.'));
      void qc.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (e) => toast.fromError(e),
  });

  return (
    <div>
      <PageHeader
        title={t('User Management')}
        description={t('Invite teammates and control what they can do.')}
        actions={
          <>
            <Link to="/app/demo-requests" className="inline-flex h-10 items-center gap-2 rounded-lg px-4 text-sm font-medium text-slate-700 ring-1 ring-inset ring-slate-300 hover:bg-slate-50">
              <Inbox className="h-4 w-4" /> {t('Demo requests')}
            </Link>
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" /> {t('Create user')}
            </Button>
          </>
        }
      />
      <Card>
        {isLoading && <Spinner />}
        {error && <ErrorState error={error} onRetry={() => void refetch()} />}
        {data && data.length === 0 && <EmptyState icon={Users} title={t('No users')} />}
        {data && data.length > 0 && (
          <Table>
            <THead>
              <tr>
                <Th>{t('User')}</Th>
                <Th>{t('Role')}</Th>
                <Th>{t('Department')}</Th>
                <Th>{t('Status')}</Th>
                <Th>{t('Last login')}</Th>
                <Th>{t('Joined')}</Th>
                <Th />
              </tr>
            </THead>
            <TBody>
              {paging.pageItems.map((u) => {
                const self = u.id === me?.id;
                return (
                  <Tr key={u.id}>
                    <Td>
                      <p className="font-medium text-slate-900">
                        {u.full_name} {self && <Badge tone="brand">{t('You')}</Badge>}
                      </p>
                      <p className="text-xs text-slate-500">{u.email}</p>
                    </Td>
                    <Td className="w-36">
                      <Select
                        aria-label={t('Role for {name}', { name: u.full_name })}
                        value={u.role}
                        disabled={self}
                        onChange={(e) => update.mutate({ id: u.id, data: { role: e.target.value as Role } })}
                        options={roleOptions}
                        className="h-8 py-1 text-xs"
                      />
                    </Td>
                    <Td>{u.department ?? '—'}</Td>
                    <Td>
                      <button
                        disabled={self}
                        onClick={() => update.mutate({ id: u.id, data: { is_active: !u.is_active } })}
                        className="disabled:cursor-not-allowed"
                        title={u.is_active ? t('Click to deactivate') : t('Click to activate')}
                      >
                        <Badge tone={u.is_active ? 'green' : 'gray'}>{u.is_active ? t('Active') : t('Inactive')}</Badge>
                      </button>
                    </Td>
                    <Td className="whitespace-nowrap text-xs">{formatDateTime(u.last_login)}</Td>
                    <Td className="whitespace-nowrap text-xs">{formatDate(u.created_at)}</Td>
                    <Td>
                      {!self && (
                        <button
                          onClick={() => window.confirm(t('Delete {name}?', { name: u.full_name })) && remove.mutate(u.id)}
                          className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          aria-label={t('Delete {name}', { name: u.full_name })}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </Td>
                  </Tr>
                );
              })}
            </TBody>
          </Table>
        )}
        {data && (
          <Pagination
            page={paging.page}
            pageSize={paging.pageSize}
            total={paging.total}
            onChange={paging.setPage}
            onPageSizeChange={paging.setPageSize}
          />
        )}
      </Card>
      <CreateUserModal open={createOpen} onClose={() => setCreateOpen(false)} />
    </div>
  );
}
