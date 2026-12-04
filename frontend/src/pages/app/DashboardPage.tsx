import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AlertTriangle, ClipboardCheck, FileText, GitCompareArrows, PlayCircle, ShieldAlert } from 'lucide-react';
import { api } from '@/api';
import { useAuth } from '@/context/AuthContext';
import { useI18n, useT } from '@/i18n/I18nContext';
import { useRunAnalysis } from '@/hooks/useRunAnalysis';
import { Button, Card, CardBody, CardHeader, EmptyState, ErrorState, PageHeader, SeverityBadge, Spinner, StatCard } from '@/components/ui';
import { SEVERITY_COLORS, timeAgo, titleCase } from '@/lib/utils';

/** Semi-circle gauge drawn with SVG: 0 = poor, 100 = healthy. */
export function HealthGauge({ score }: { score: number }) {
  const t = useT();
  const clamped = Math.max(0, Math.min(100, score));
  const angle = Math.PI * (1 - clamped / 100);
  const x = 100 + 80 * Math.cos(angle);
  const y = 100 - 80 * Math.sin(angle);
  const color = clamped >= 75 ? '#10b981' : clamped >= 50 ? '#f59e0b' : '#e11d48';
  const large = 0; // a half circle never needs the large-arc flag
  return (
    <div className="flex flex-col items-center">
      <svg viewBox="0 0 200 115" className="w-full max-w-[240px]" role="img" aria-label={t('Knowledge health {score} out of 100', { score: Math.round(clamped) })}>
        <path d="M20 100 A80 80 0 0 1 180 100" fill="none" className="stroke-slate-200" strokeWidth="16" strokeLinecap="round" />
        {clamped > 0 && <path d={`M20 100 A80 80 0 ${large} 1 ${x.toFixed(2)} ${y.toFixed(2)}`} fill="none" stroke={color} strokeWidth="16" strokeLinecap="round" />}
        <text x="100" y="92" textAnchor="middle" className="fill-slate-900 text-[32px] font-bold">
          {Math.round(clamped)}
        </text>
        <text x="100" y="110" textAnchor="middle" className="fill-slate-400 text-[10px]">
          {t('out of 100')}
        </text>
      </svg>
      <p className="mt-2 text-sm font-medium" style={{ color }}>
        {clamped >= 75 ? t('Healthy') : clamped >= 50 ? t('Needs attention') : t('At risk')}
      </p>
    </div>
  );
}

export default function DashboardPage() {
  const { can } = useAuth();
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['dashboard'], queryFn: api.dashboard });
  const run = useRunAnalysis();
  const { t, lang } = useI18n();

  return (
    <div>
      <PageHeader
        title={t('Dashboard')}
        description={t("A live overview of your organization's knowledge health.")}
        actions={
          can('analyst') && (
            <Button onClick={() => run.mutate()} loading={run.isPending}>
              <PlayCircle className="h-4 w-4" /> {t('Run full analysis')}
            </Button>
          )
        }
      />
      {isLoading && <Spinner />}
      {error && <ErrorState error={error} onRetry={() => void refetch()} />}
      {data && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <StatCard label={t('Documents')} value={data.total_documents} icon={FileText} hint={t('{count} analysed', { count: data.processed_documents })} />
            <StatCard label={t('Outdated items')} value={data.outdated_count} icon={AlertTriangle} tone="red" hint={t('Open findings')} />
            <StatCard label={t('Conflicts')} value={data.conflict_count} icon={GitCompareArrows} tone="orange" hint={t('Open findings')} />
            <StatCard label={t('Open actions')} value={data.open_actions} icon={ClipboardCheck} tone="blue" />
            <StatCard label={t('High-risk documents')} value={data.high_risk_documents} icon={ShieldAlert} tone="teal" />
          </div>

          {data.total_documents === 0 && (
            <Card>
              <EmptyState
                icon={FileText}
                title={t('No documents yet')}
                description={t('Upload your first policies, FAQs or procedures to start detecting outdated knowledge.')}
                action={
                  <Link to="/app/documents" className="text-sm font-semibold text-brand-600">
                    {t('Go to Documents')} →
                  </Link>
                }
              />
            </Card>
          )}

          <div className="grid gap-6 lg:grid-cols-3">
            <Card>
              <CardHeader title={t('Knowledge health score')} description={t('Share of knowledge free of open findings')} />
              <CardBody>
                <HealthGauge score={data.knowledge_health_score} />
              </CardBody>
            </Card>
            <Card className="lg:col-span-2">
              <CardHeader title={t('Findings trend')} description={t('New findings detected in the last 14 days')} />
              <CardBody className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data.findings_trend} margin={{ left: -20, right: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                    <XAxis dataKey="date" tickFormatter={(d: string) => d.slice(5)} tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Line type="monotone" dataKey="outdated" name={t('Outdated')} stroke="#e11d48" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="conflicts" name={t('Conflicts')} stroke="#f97316" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </CardBody>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader title={t('Documents by department')} />
              <CardBody className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.documents_by_department} margin={{ left: -20, right: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                    <XAxis dataKey="department" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" name={t('Documents')} fill="#4f46e5" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardBody>
            </Card>
            <Card>
              <CardHeader title={t('Risk distribution')} description={t('Documents by risk level')} />
              <CardBody className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={data.risk_distribution} dataKey="count" nameKey="level" innerRadius={50} outerRadius={80} paddingAngle={2}>
                      {data.risk_distribution.map((r) => (
                        <Cell key={r.level} fill={SEVERITY_COLORS[r.level]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(v: number, n: string) => [v, t(titleCase(n))]} />
                    <Legend formatter={(v: string) => t(titleCase(v))} wrapperStyle={{ fontSize: 12 }} />
                  </PieChart>
                </ResponsiveContainer>
              </CardBody>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader title={t('Top risk documents')} action={<Link to="/app/risk" className="text-xs font-semibold text-brand-600">{t('View all')}</Link>} />
              {data.top_risk_documents.length === 0 ? (
                <EmptyState title={t('No risky documents')} description={t('Great — nothing needs urgent attention.')} />
              ) : (
                <ul className="divide-y divide-slate-100">
                  {data.top_risk_documents.map((d) => (
                    <li key={d.id} className="flex items-center gap-3 px-5 py-3">
                      <div className="min-w-0 flex-1">
                        <Link to={`/app/documents/${d.id}`} className="block truncate text-sm font-medium text-slate-900 hover:text-brand-700">
                          {d.title}
                        </Link>
                        <p className="text-xs text-slate-500">{d.department}</p>
                      </div>
                      <span className="text-sm font-semibold text-slate-700">{Math.round(d.risk_score)}</span>
                      <SeverityBadge severity={d.risk_level} />
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <Card>
              <CardHeader title={t('Recent activity')} />
              {data.recent_activity.length === 0 ? (
                <EmptyState title={t('No activity yet')} />
              ) : (
                <ul className="divide-y divide-slate-100">
                  {data.recent_activity.slice(0, 8).map((a) => (
                    <li key={a.id} className="flex items-start gap-3 px-5 py-3 text-sm">
                      <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand-500" />
                      <div className="flex-1">
                        <p className="text-slate-700">
                          <span className="font-medium text-slate-900">{a.user_name ?? t('System')}</span>{' '}
                          {lang === 'en' ? titleCase(a.action).toLowerCase() : t(titleCase(a.action))}{' '}
                          <span className="text-slate-500">
                            {lang === 'en' ? a.entity_type : t(titleCase(a.entity_type))}
                            {a.entity_id ? ` #${a.entity_id}` : ''}
                          </span>
                        </p>
                        <p className="text-xs text-slate-400">{timeAgo(a.created_at)}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
