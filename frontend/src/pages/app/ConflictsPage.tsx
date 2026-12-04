import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { GitCompareArrows } from 'lucide-react';
import { api } from '@/api';
import { useAuth } from '@/context/AuthContext';
import { useFindingMutations } from '@/hooks/useFindingMutations';
import { usePagination } from '@/hooks/usePagination';
import { ActionFormModal, type ActionDraft } from '@/components/ActionFormModal';
import { ConflictCard } from '@/components/FindingCards';
import { Card, EmptyState, ErrorState, PageHeader, Pagination, Spinner } from '@/components/ui';
import { useT } from '@/i18n/I18nContext';
import { FindingFilters } from './FindingFilters';

export default function ConflictsPage() {
  const t = useT();
  const { can } = useAuth();
  const [status, setStatus] = useState('open');
  const [severity, setSeverity] = useState('');
  const [draft, setDraft] = useState<ActionDraft | undefined>();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['conflicts', status, severity],
    queryFn: () => api.conflicts.list({ status, severity }),
  });
  const { conflict } = useFindingMutations();
  const paging = usePagination(data, 'conflicts', 10, [status, severity]);

  return (
    <div>
      <PageHeader
        title={t('Conflict Detection')}
        description={t('Statements in different documents that discuss the same topic but disagree.')}
        actions={<FindingFilters status={status} severity={severity} onStatus={setStatus} onSeverity={setSeverity} />}
      />
      {isLoading && <Spinner />}
      {error && <ErrorState error={error} onRetry={() => void refetch()} />}
      {data && data.length === 0 && (
        <Card>
          <EmptyState icon={GitCompareArrows} title={t('No conflicts found')} description={t('Your documents are consistent with each other for this filter.')} />
        </Card>
      )}
      {data && data.length > 0 && (
        <div className="space-y-4">
          <p className="text-sm text-slate-500">{t('{count} conflict(s)', { count: data.length })}</p>
          {paging.pageItems.map((item) => (
            <ConflictCard
              key={item.id}
              item={item}
              canEdit={can('analyst')}
              busy={conflict.isPending}
              onStatus={(s) => conflict.mutate({ id: item.id, status: s })}
              onCreateAction={() =>
                setDraft({
                  title: t('Resolve conflict: {a} vs {b}', { a: item.document_a_title, b: item.document_b_title }),
                  description: `A: ${item.statement_a}\n\nB: ${item.statement_b}\n\n${item.explanation}`,
                  document_id: item.document_a_id,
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
