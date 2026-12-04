import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertOctagon, AlertTriangle, Bell, CheckCheck, CheckCircle2, Info } from 'lucide-react';
import { api } from '@/api';
import { usePagination } from '@/hooks/usePagination';
import { Button, Card, EmptyState, ErrorState, PageHeader, Pagination, Spinner, toast } from '@/components/ui';
import { cn, formatDateTime, timeAgo } from '@/lib/utils';
import { useT } from '@/i18n/I18nContext';
import type { Notification } from '@/types';

const ICONS: Record<Notification['type'], { icon: typeof Info; cls: string }> = {
  info: { icon: Info, cls: 'bg-sky-50 text-sky-600' },
  warning: { icon: AlertTriangle, cls: 'bg-amber-50 text-amber-600' },
  critical: { icon: AlertOctagon, cls: 'bg-rose-50 text-rose-600' },
  success: { icon: CheckCircle2, cls: 'bg-emerald-50 text-emerald-600' },
};

export default function NotificationsPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const t = useT();
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['notifications', 'list'], queryFn: api.notifications.list });
  const refresh = () => void qc.invalidateQueries({ queryKey: ['notifications'] });
  const markOne = useMutation({ mutationFn: api.notifications.markRead, onSuccess: refresh, onError: (e) => toast.fromError(e) });
  const markAll = useMutation({
    mutationFn: api.notifications.markAllRead,
    onSuccess: (r) => {
      toast.success(t('{count} notification(s) marked as read.', { count: r.updated }));
      refresh();
    },
    onError: (e) => toast.fromError(e),
  });
  const unread = data?.filter((n) => !n.is_read).length ?? 0;
  const paging = usePagination(data, 'notifications', 10);

  return (
    <div>
      <PageHeader
        title={t('Notifications')}
        description={t('{count} unread', { count: unread })}
        actions={
          <Button variant="secondary" onClick={() => markAll.mutate()} disabled={unread === 0} loading={markAll.isPending}>
            <CheckCheck className="h-4 w-4" /> {t('Mark all as read')}
          </Button>
        }
      />
      <Card>
        {isLoading && <Spinner />}
        {error && <ErrorState error={error} onRetry={() => void refetch()} />}
        {data && data.length === 0 && <EmptyState icon={Bell} title={t('No notifications')} description={t("You'll be notified about high-severity findings and assigned actions.")} />}
        <ul className="divide-y divide-slate-100">
          {paging.pageItems.map((n) => {
            const { icon: Icon, cls } = ICONS[n.type];
            return (
              <li key={n.id} className={cn('flex gap-4 px-5 py-4', !n.is_read && 'bg-brand-50/40')}>
                <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-lg', cls)}>
                  <Icon className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-slate-900">{n.title}</p>
                    {!n.is_read && <span className="h-2 w-2 rounded-full bg-brand-500" aria-label={t('unread')} />}
                  </div>
                  <p className="mt-0.5 text-sm text-slate-600">{n.message}</p>
                  <p className="mt-1 text-xs text-slate-400" title={formatDateTime(n.created_at)}>
                    {timeAgo(n.created_at)}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-2">
                  {n.link && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        if (!n.is_read) markOne.mutate(n.id);
                        navigate(n.link ?? '/app/dashboard');
                      }}
                    >
                      {t('View')}
                    </Button>
                  )}
                  {!n.is_read && (
                    <Button size="sm" variant="ghost" onClick={() => markOne.mutate(n.id)}>
                      {t('Mark read')}
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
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
    </div>
  );
}
