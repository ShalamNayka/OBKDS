import { useState } from 'react';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { History } from 'lucide-react';
import { api } from '@/api';
import { usePageState } from '@/hooks/usePagination';
import { Badge, Card, EmptyState, ErrorState, PageHeader, Pagination, Select, Spinner, TBody, THead, Table, Td, Th, Tr } from '@/components/ui';
import { useT } from '@/i18n/I18nContext';
import { formatDateTime, titleCase } from '@/lib/utils';

const ACTIONS = ['login', 'register', 'upload', 'create', 'update', 'delete', 'analyze', 'resolve', 'dismiss', 'sync'];
const ENTITIES = ['user', 'document', 'outdated_item', 'conflict', 'corrective_action', 'integration', 'settings', 'demo_request', 'analysis'];

export default function AuditLogsPage() {
  const [action, setAction] = useState('');
  const [entity, setEntity] = useState('');
  const { page, setPage, pageSize, setPageSize } = usePageState('audit-logs', 50, [action, entity]);
  const t = useT();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['audit-logs', action, entity, page, pageSize],
    queryFn: () => api.auditLogs({ action, entity_type: entity, page, page_size: pageSize }),
    placeholderData: keepPreviousData,
  });

  return (
    <div>
      <PageHeader
        title={t('Audit Logs')}
        description={t('A tamper-evident history of who did what, and when.')}
        actions={
          <div className="grid grid-cols-2 gap-3 sm:w-96">
            <Select
              aria-label={t('Action filter')}
              value={action}
              onChange={(e) => {
                setAction(e.target.value);
                setPage(1);
              }}
              placeholder={t('All actions')}
              options={ACTIONS.map((a) => ({ value: a, label: t(titleCase(a)) }))}
            />
            <Select
              aria-label={t('Entity filter')}
              value={entity}
              onChange={(e) => {
                setEntity(e.target.value);
                setPage(1);
              }}
              placeholder={t('All entities')}
              options={ENTITIES.map((a) => ({ value: a, label: t(titleCase(a)) }))}
            />
          </div>
        }
      />
      <Card>
        {isLoading && <Spinner />}
        {error && <ErrorState error={error} onRetry={() => void refetch()} />}
        {data && data.items.length === 0 && <EmptyState icon={History} title={t('No audit entries')} />}
        {data && data.items.length > 0 && (
          <>
            <Table>
              <THead>
                <tr>
                  <Th>{t('Time')}</Th>
                  <Th>{t('User')}</Th>
                  <Th>{t('Action')}</Th>
                  <Th>{t('Entity')}</Th>
                  <Th>{t('Details')}</Th>
                </tr>
              </THead>
              <TBody>
                {data.items.map((l) => (
                  <Tr key={l.id}>
                    <Td className="whitespace-nowrap text-xs">{formatDateTime(l.created_at)}</Td>
                    <Td className="whitespace-nowrap">{l.user_name ?? t('System')}</Td>
                    <Td>
                      <Badge tone="brand">{t(titleCase(l.action))}</Badge>
                    </Td>
                    <Td className="whitespace-nowrap text-xs">
                      {t(titleCase(l.entity_type))}
                      {l.entity_id !== null && ` #${l.entity_id}`}
                    </Td>
                    <Td className="max-w-md">
                      <code className="block truncate text-[11px] text-slate-500" title={JSON.stringify(l.details)}>
                        {Object.keys(l.details ?? {}).length ? JSON.stringify(l.details) : '—'}
                      </code>
                    </Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
            <Pagination page={page} pageSize={pageSize} total={data.total} onChange={setPage} onPageSizeChange={setPageSize} />
          </>
        )}
      </Card>
    </div>
  );
}
