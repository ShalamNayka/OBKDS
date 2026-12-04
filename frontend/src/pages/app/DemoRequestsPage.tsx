import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Inbox, Mail } from 'lucide-react';
import { api } from '@/api';
import { usePagination } from '@/hooks/usePagination';
import { Card, EmptyState, ErrorState, PageHeader, Pagination, Select, Spinner, StatCard, TBody, THead, Table, Td, Th, Tr, toast } from '@/components/ui';
import { formatDateTime } from '@/lib/utils';
import { useT } from '@/i18n/I18nContext';
import type { DemoRequest } from '@/types';

const STATUSES: { value: DemoRequest['status']; label: string }[] = [
  { value: 'new', label: 'New' },
  { value: 'contacted', label: 'Contacted' },
  { value: 'closed', label: 'Closed' },
];

/** Admin interface for demo requests submitted on the public website. */
export default function DemoRequestsPage() {
  const qc = useQueryClient();
  const [filter, setFilter] = useState('');
  const t = useT();
  const statusOptions = STATUSES.map((s) => ({ value: s.value, label: t(s.label) }));
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['demo-requests'], queryFn: api.demoRequests.list });
  const update = useMutation({
    mutationFn: ({ id, status }: { id: number; status: DemoRequest['status'] }) => api.demoRequests.update(id, status),
    onSuccess: () => {
      toast.success(t('Status updated.'));
      void qc.invalidateQueries({ queryKey: ['demo-requests'] });
    },
    onError: (e) => toast.fromError(e),
  });
  const rows = (data ?? []).filter((d) => !filter || d.status === filter);
  const paging = usePagination(rows, 'demo-requests', 10, [filter]);
  const count = (s: DemoRequest['status']) => data?.filter((d) => d.status === s).length ?? 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('Demo Requests')}
        description={t('Submissions from the public “Request a Demo” form.')}
        actions={
          <div className="w-44">
            <Select aria-label={t('Status filter')} value={filter} onChange={(e) => setFilter(e.target.value)} placeholder={t('All statuses')} options={statusOptions} />
          </div>
        }
      />
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label={t('New')} value={count('new')} icon={Inbox} />
        <StatCard label={t('Contacted')} value={count('contacted')} icon={Mail} tone="blue" />
        <StatCard label={t('Closed')} value={count('closed')} icon={Inbox} tone="green" />
      </div>
      <Card>
        {isLoading && <Spinner />}
        {error && <ErrorState error={error} onRetry={() => void refetch()} />}
        {data && rows.length === 0 && <EmptyState icon={Inbox} title={t('No demo requests')} description={t('Requests submitted on the website will appear here.')} />}
        {rows.length > 0 && (
          <Table>
            <THead>
              <tr>
                <Th>{t('Received')}</Th>
                <Th>{t('Contact')}</Th>
                <Th>{t('Company')}</Th>
                <Th>{t('Message')}</Th>
                <Th>{t('Status')}</Th>
              </tr>
            </THead>
            <TBody>
              {paging.pageItems.map((d) => (
                <Tr key={d.id}>
                  <Td className="whitespace-nowrap text-xs">{formatDateTime(d.created_at)}</Td>
                  <Td>
                    <p className="font-medium text-slate-900">{d.full_name}</p>
                    <a href={`mailto:${d.email}`} className="text-xs text-brand-700 hover:underline">
                      {d.email}
                    </a>
                    <p className="text-xs text-slate-500">{d.job_role}</p>
                  </Td>
                  <Td>
                    <p>{d.company}</p>
                    <p className="text-xs text-slate-500">{t('{size} employees', { size: d.company_size })}</p>
                  </Td>
                  <Td className="max-w-sm text-xs text-slate-600">{d.message ?? '—'}</Td>
                  <Td className="w-36">
                    <Select
                      aria-label={t('Status for {name}', { name: d.full_name })}
                      value={d.status}
                      onChange={(e) => update.mutate({ id: d.id, status: e.target.value as DemoRequest['status'] })}
                      options={statusOptions}
                      className="h-8 py-1 text-xs"
                    />
                  </Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        )}
        <Pagination
          page={paging.page}
          pageSize={paging.pageSize}
          total={paging.total}
          onChange={paging.setPage}
          onPageSizeChange={paging.setPageSize}
        />
      </Card>
    </div>
  );
}
