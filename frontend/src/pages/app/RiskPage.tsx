import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Gauge } from 'lucide-react';
import { api } from '@/api';
import { usePagination } from '@/hooks/usePagination';
import { Card, CardBody, CardHeader, EmptyState, ErrorState, PageHeader, Pagination, SeverityBadge, Spinner, TBody, THead, Table, Td, Th, Tr } from '@/components/ui';
import { useT } from '@/i18n/I18nContext';
import { SEVERITY_COLORS, riskLevelFromScore } from '@/lib/utils';

export default function RiskPage() {
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['risk'], queryFn: api.risk });
  const sorted = useMemo(() => [...(data?.documents ?? [])].sort((a, b) => b.risk_score - a.risk_score), [data]);
  const paging = usePagination(sorted, 'risk-register', 10);
  const t = useT();

  return (
    <div className="space-y-6">
      <PageHeader title={t('Risk Analysis')} description={t('Which documents and departments carry the most risk from outdated or conflicting knowledge.')} />
      {isLoading && <Spinner />}
      {error && <ErrorState error={error} onRetry={() => void refetch()} />}
      {data && (
        <>
          <div className="grid gap-6 lg:grid-cols-3">
            <Card className="flex flex-col items-center justify-center p-6 text-center">
              <p className="text-sm font-medium text-slate-500">{t('Overall knowledge risk')}</p>
              <p className="mt-2 text-6xl font-extrabold" style={{ color: SEVERITY_COLORS[riskLevelFromScore(data.overall_score)] }}>
                {Math.round(data.overall_score)}
              </p>
              <div className="mt-2">
                <SeverityBadge severity={riskLevelFromScore(data.overall_score)} />
              </div>
              <p className="mt-4 text-xs text-slate-500">{t('0 = no risk · 100 = critical. Based on severity of open findings, business category and number of dependent documents.')}</p>
            </Card>
            <Card className="lg:col-span-2">
              <CardHeader title={t('Risk by department')} description={t('Average document risk score')} />
              <CardBody className="h-72">
                {data.by_department.length === 0 ? (
                  <EmptyState title={t('No data')} />
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.by_department} margin={{ left: -20, right: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                      <XAxis dataKey="department" tick={{ fontSize: 11 }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                      <Tooltip formatter={(v: number) => Math.round(v)} />
                      <Bar dataKey="score" name={t('Risk score')} radius={[6, 6, 0, 0]}>
                        {data.by_department.map((d) => (
                          <Cell key={d.department} fill={SEVERITY_COLORS[riskLevelFromScore(d.score)]} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </CardBody>
            </Card>
          </div>
          <Card>
            <CardHeader title={t('Document risk register')} description={t('Sorted by risk score')} />
            {data.documents.length === 0 ? (
              <EmptyState icon={Gauge} title={t('No documents to assess')} />
            ) : (
              <Table>
                <THead>
                  <tr>
                    <Th>{t('Document')}</Th>
                    <Th>{t('Score')}</Th>
                    <Th>{t('Level')}</Th>
                    <Th>{t('Outdated')}</Th>
                    <Th>{t('Conflicts')}</Th>
                    <Th>{t('Dependants')}</Th>
                    <Th>{t('Risk factors')}</Th>
                  </tr>
                </THead>
                <TBody>
                  {paging.pageItems.map((d) => (
                      <Tr key={d.id}>
                        <Td>
                          <Link to={`/app/documents/${d.id}`} className="font-medium text-slate-900 hover:text-brand-700">
                            {d.title}
                          </Link>
                          <p className="text-xs text-slate-500">{d.department}</p>
                        </Td>
                        <Td>
                          <div className="flex items-center gap-2">
                            <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-100">
                              <div className="h-full rounded-full" style={{ width: `${d.risk_score}%`, background: SEVERITY_COLORS[d.risk_level] }} />
                            </div>
                            <span className="text-xs font-semibold">{Math.round(d.risk_score)}</span>
                          </div>
                        </Td>
                        <Td>
                          <SeverityBadge severity={d.risk_level} />
                        </Td>
                        <Td>{d.outdated_count}</Td>
                        <Td>{d.conflict_count}</Td>
                        <Td>{d.dependent_count}</Td>
                        <Td className="max-w-sm">
                          {d.factors.length === 0 ? (
                            <span className="text-xs text-slate-400">—</span>
                          ) : (
                            <ul className="list-disc space-y-0.5 pl-4 text-xs text-slate-600">
                              {d.factors.map((f) => (
                                <li key={f}>{f}</li>
                              ))}
                            </ul>
                          )}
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
        </>
      )}
    </div>
  );
}
