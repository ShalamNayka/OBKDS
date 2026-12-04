import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Compass, Search, Sparkles } from 'lucide-react';
import { api } from '@/api';
import { useDebounce } from '@/hooks/useDebounce';
import { usePagination } from '@/hooks/usePagination';
import { Badge, Button, Card, CardHeader, EmptyState, ErrorState, PageHeader, Select, Spinner, Pagination, StatusBadge, TBody, THead, Table, Td, Th, Tr } from '@/components/ui';
import { useT } from '@/i18n/I18nContext';
import { cn, formatDate, percent, titleCase } from '@/lib/utils';
import { toOptions } from './documentOptions';

const FACT_TYPES = ['monetary', 'percentage', 'duration', 'date', 'count'];

export default function KnowledgeExplorerPage() {
  const t = useT();
  const [query, setQuery] = useState('');
  const [factSearch, setFactSearch] = useState('');
  const [factType, setFactType] = useState('');
  const [department, setDepartment] = useState('');
  const debouncedFact = useDebounce(factSearch, 300);

  const { data: departments } = useQuery({ queryKey: ['departments'], queryFn: api.documents.departments });
  const facts = useQuery({
    queryKey: ['facts', debouncedFact, factType, department],
    queryFn: () => api.knowledge.facts({ search: debouncedFact, fact_type: factType, department }),
  });
  const factPages = usePagination(facts.data, 'knowledge-facts', 20, [debouncedFact, factType, department]);
  // Semantic search is a mutation-style call: it runs only when the user submits.
  const semantic = useMutation({ mutationFn: (q: string) => api.knowledge.search(q, 10) });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (query.trim().length >= 2) semantic.mutate(query.trim());
  };

  return (
    <div className="space-y-6">
      <PageHeader title={t('Knowledge Explorer')} description={t('Search your knowledge base by meaning and browse every structured fact the AI extracted.')} />

      <Card className="p-5">
        <form onSubmit={submit} className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Sparkles className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-500" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('Semantic search, e.g. "how long do customers have to return a product?"')}
              className="h-11 w-full rounded-lg border-0 pl-9 text-sm ring-1 ring-inset ring-slate-300 focus:ring-2 focus:ring-brand-500"
              aria-label={t('Semantic search')}
            />
          </div>
          <Button type="submit" size="lg" loading={semantic.isPending}>
            <Search className="h-4 w-4" /> {t('Search')}
          </Button>
        </form>
        <p className="mt-2 text-xs text-slate-500">{t('Semantic search compares the meaning of your question with every passage using sentence embeddings — exact keywords are not required.')}</p>
        {semantic.error && <ErrorState error={semantic.error} />}
        {semantic.data && semantic.data.length === 0 && <EmptyState title={t('No matching passages')} />}
        {semantic.data && semantic.data.length > 0 && (
          <ul className="mt-5 space-y-3">
            {semantic.data.map((r) => (
              <li key={r.chunk_id} className={cn('rounded-lg border p-4', r.document_status === 'outdated' ? 'border-rose-200 bg-rose-50/50' : 'border-slate-200')}>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <Link to={`/app/documents/${r.document_id}`} className="font-semibold text-brand-700 hover:underline">
                    {r.document_title}
                  </Link>
                  <span className="text-slate-400">·</span>
                  <span className="text-slate-500">{r.department}</span>
                  <StatusBadge status={r.document_status} />
                  <span className="text-slate-500">{t('Effective {date}', { date: formatDate(r.effective_date) })}</span>
                  <Badge tone="teal" className="ml-auto">
                    {t('{score} match', { score: percent(r.score) })}
                  </Badge>
                </div>
                <p className="mt-2 text-sm text-slate-700">{r.text}</p>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <CardHeader title={t('Extracted facts')} description={t('Amounts, percentages, durations, dates and counts found in documents. Outdated facts are highlighted.')} />
        {/* px-5 matches the card header so filters, column headings and rows share one left edge */}
        <div className="grid gap-3 border-b border-slate-100 px-5 py-4 md:grid-cols-3">
          <input
            value={factSearch}
            onChange={(e) => setFactSearch(e.target.value)}
            placeholder={t('Filter facts by text…')}
            className="h-10 rounded-lg border-0 px-3 text-sm ring-1 ring-inset ring-slate-300 focus:ring-2 focus:ring-brand-500"
            aria-label={t('Filter facts')}
          />
          <Select aria-label={t('Fact type')} value={factType} onChange={(e) => setFactType(e.target.value)} placeholder="All fact types" options={FACT_TYPES.map((ft) => ({ value: ft, label: t(titleCase(ft)) }))} />
          <Select aria-label={t('Department')} value={department} onChange={(e) => setDepartment(e.target.value)} placeholder="All departments" options={toOptions(departments ?? [])} />
        </div>
        {facts.isLoading && <Spinner />}
        {facts.error && <ErrorState error={facts.error} onRetry={() => void facts.refetch()} />}
        {facts.data && facts.data.length === 0 && <EmptyState icon={Compass} title={t('No facts found')} description={t('Upload documents with numbers, dates or durations to populate the explorer.')} />}
        {facts.data && facts.data.length > 0 && (
          // Fixed column proportions: widths no longer jump when a filter (e.g. a department) changes the rows,
          // and long document titles wrap instead of squeezing the Sentence column.
          <Table className="min-w-[860px] table-fixed">
            <colgroup>
              <col className="w-[20%]" />
              <col className="w-[12%]" />
              <col className="w-[11%]" />
              <col className="w-[22%]" />
              <col className="w-[35%]" />
            </colgroup>
            <THead>
              <tr>
                <Th className="pl-5">{t('Subject')}</Th>
                <Th>{t('Value')}</Th>
                <Th>{t('Type')}</Th>
                <Th>{t('Document')}</Th>
                <Th className="pr-5">{t('Sentence')}</Th>
              </tr>
            </THead>
            <TBody>
              {factPages.pageItems.map((f) => (
                <Tr key={f.id} className={cn(f.is_outdated && 'bg-rose-50/70')}>
                  <Td className="break-words pl-5 font-medium text-slate-900">
                    {f.subject}
                    {f.is_outdated && (
                      <span className="mt-1 block">
                        <Badge tone="red">{t('Outdated')}</Badge>
                      </span>
                    )}
                  </Td>
                  <Td className="break-words font-mono text-xs">{f.value_text}</Td>
                  <Td>
                    <Badge tone="brand">{t(titleCase(f.fact_type))}</Badge>
                  </Td>
                  <Td className="break-words text-xs">
                    <Link to={`/app/documents/${f.document_id}`} className="font-medium text-brand-700 hover:underline">
                      {f.document_title}
                    </Link>
                    <p className="mt-0.5 text-slate-500">
                      {f.department} · {formatDate(f.effective_date)}
                    </p>
                  </Td>
                  <Td className="break-words pr-5 text-xs leading-relaxed text-slate-600">{f.sentence}</Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        )}
        {facts.data && (
          <Pagination
            page={factPages.page}
            pageSize={factPages.pageSize}
            total={factPages.total}
            onChange={factPages.setPage}
            onPageSizeChange={factPages.setPageSize}
          />
        )}
      </Card>
    </div>
  );
}
