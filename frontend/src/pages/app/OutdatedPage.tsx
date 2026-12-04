import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { TriangleAlert } from 'lucide-react';
import { api } from '@/api';
import { useAuth } from '@/context/AuthContext';
import { useFindingMutations } from '@/hooks/useFindingMutations';
import { usePagination } from '@/hooks/usePagination';
import { ActionFormModal, type ActionDraft } from '@/components/ActionFormModal';
import { OutdatedCard } from '@/components/FindingCards';
import { Card, EmptyState, ErrorState, PageHeader, Pagination, Spinner } from '@/components/ui';
import { useT } from '@/i18n/I18nContext';
import { FindingFilters } from './FindingFilters';

export default function OutdatedPage() {
  const t = useT();
  const { can } = useAuth();
  const [status, setStatus] = useState('open');
  const [severity, setSeverity] = useState('');
  const [draft, setDraft] = useState<ActionDraft | undefined>();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['outdated', status, severity],
    queryFn: () => api.outdated.list({ status, severity }),
  });
  const { outdated } = useFindingMutations();
  const paging = usePagination(data, 'outdated', 10, [status, severity]);

  return (
    <div>
      <PageHeader
        title={t('Outdated Information')}
        description={t('Statements that have been replaced by newer information in another document, or that are marked as expired.')}
        actions={<FindingFilters status={status} severity={severity} onStatus={setStatus} onSeverity={setSeverity} />}
      />
      {isLoading && <Spinner />}
      {error && <ErrorState error={error} onRetry={() => void refetch()} />}
      {data && data.length === 0 && (
        <Card>
          <EmptyState icon={TriangleAlert} title={t('No outdated information found')} description={t('Upload newer documents or run the analysis to detect outdated statements.')} />
        </Card>
      )}
      {data && data.length > 0 && (
        <div className="space-y-4">
          <p className="text-sm text-slate-500">{t('{count} finding(s)', { count: data.length })}</p>
          {paging.pageItems.map((item) => (
            <OutdatedCard
              key={item.id}
              item={item}
              canEdit={can('analyst')}
              busy={outdated.isPending}
              onStatus={(s) => outdated.mutate({ id: item.id, status: s })}
              onCreateAction={() =>
                setDraft({
                  title: t('Update outdated statement in "{title}"', { title: item.document_title }),
                  description: [
                    t('Outdated: {statement}', { statement: item.statement }),
                    t('Current: {current}', { current: item.current_statement ?? t('n/a') }),
                    t('Reason: {reason}', { reason: item.reason }),
                  ].join('\n\n'),
                  document_id: item.document_id,
                  priority: item.severity,
                })
              }
            />
          ))}
          <Card>
            <Pagination
              className="border-t-0"
              page={paging.page}
              pageSize={paging.pageSize}
              total={paging.total}
              onChange={paging.setPage}
              onPageSizeChange={paging.setPageSize}
            />
          </Card>
        </div>
      )}
      <ActionFormModal open={Boolean(draft)} onClose={() => setDraft(undefined)} draft={draft} />
    </div>
  );
}
