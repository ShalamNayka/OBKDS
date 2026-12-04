// Cards that show a single finding: an outdated statement or a conflict.
// Used on the Outdated / Conflicts pages and on the document detail page.
import { Link } from 'react-router-dom';
import { ArrowRight, Check, ClipboardPlus, X } from 'lucide-react';
import { Badge, Button, SeverityBadge, StatusBadge } from '@/components/ui';
import { useT } from '@/i18n/I18nContext';
import { formatDate, percent, titleCase } from '@/lib/utils';
import type { Conflict, FindingStatus, OutdatedItem } from '@/types';

interface CardActions {
  canEdit: boolean;
  onStatus: (status: FindingStatus) => void;
  onCreateAction?: () => void;
  busy?: boolean;
}

function FindingButtons({ status, canEdit, onStatus, onCreateAction, busy }: CardActions & { status: FindingStatus }) {
  const t = useT();
  if (!canEdit) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {status === 'open' ? (
        <>
          <Button size="sm" variant="secondary" onClick={() => onStatus('resolved')} disabled={busy}>
            <Check className="h-3.5 w-3.5 text-emerald-600" /> {t('Resolve')}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => onStatus('dismissed')} disabled={busy}>
            <X className="h-3.5 w-3.5" /> {t('Dismiss')}
          </Button>
          {onCreateAction && (
            <Button size="sm" variant="ghost" onClick={onCreateAction}>
              <ClipboardPlus className="h-3.5 w-3.5" /> {t('Create action')}
            </Button>
          )}
        </>
      ) : (
        <Button size="sm" variant="ghost" onClick={() => onStatus('open')} disabled={busy}>
          {t('Reopen')}
        </Button>
      )}
    </div>
  );
}

export function OutdatedCard({ item, ...actions }: { item: OutdatedItem } & CardActions) {
  const t = useT();
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
      <div className="flex flex-wrap items-center gap-2">
        <SeverityBadge severity={item.severity} />
        <StatusBadge status={item.status} />
        <Badge tone="brand">{t(titleCase(item.detection_method))}</Badge>
        <span className="text-xs text-slate-500">{t('Confidence {value}', { value: percent(item.confidence) })}</span>
        <span className="ml-auto text-xs text-slate-400">{formatDate(item.detected_at)}</span>
      </div>
      <div className="mt-4 grid gap-3 md:grid-cols-[1fr,auto,1fr] md:items-stretch">
        <div className="rounded-lg bg-rose-50 p-4 ring-1 ring-rose-100">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-rose-600">{t('Outdated statement')}</p>
          <p className="mt-1.5 text-sm text-slate-800">{item.statement}</p>
          <Link to={`/app/documents/${item.document_id}`} className="mt-2 block text-xs font-medium text-rose-700 hover:underline">
            {item.document_title} · {item.department}
          </Link>
        </div>
        <div className="hidden items-center md:flex">
          <ArrowRight className="h-5 w-5 text-slate-300" />
        </div>
        <div className="rounded-lg bg-emerald-50 p-4 ring-1 ring-emerald-100">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-600">{t('Current information')}</p>
          <p className="mt-1.5 text-sm text-slate-800">{item.current_statement ?? t('No replacement statement found — review this content.')}</p>
          {item.newer_document_id && (
            <Link to={`/app/documents/${item.newer_document_id}`} className="mt-2 block text-xs font-medium text-emerald-700 hover:underline">
              {item.newer_document_title}
            </Link>
          )}
        </div>
      </div>
      <p className="mt-3 text-sm text-slate-600">
        <span className="font-medium text-slate-700">{t('Why:')} </span>
        {item.reason}
      </p>
      <div className="mt-4">
        <FindingButtons status={item.status} {...actions} />
      </div>
    </div>
  );
}

export function ConflictCard({ item, ...actions }: { item: Conflict } & CardActions) {
  const t = useT();
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
      <div className="flex flex-wrap items-center gap-2">
        <SeverityBadge severity={item.severity} />
        <StatusBadge status={item.status} />
        <Badge tone="orange">{t('{type} conflict', { type: t(titleCase(item.conflict_type)) })}</Badge>
        <span className="text-xs text-slate-500">{t('Similarity {value}', { value: percent(item.similarity) })}</span>
        <span className="ml-auto text-xs text-slate-400">{formatDate(item.detected_at)}</span>
      </div>
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        {[
          { key: 'a', label: t('Statement A'), text: item.statement_a, id: item.document_a_id, title: item.document_a_title },
          { key: 'b', label: t('Statement B'), text: item.statement_b, id: item.document_b_id, title: item.document_b_title },
        ].map((s) => (
          <div key={s.key} className="rounded-lg bg-slate-50 p-4 ring-1 ring-slate-200">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{s.label}</p>
            <p className="mt-1.5 text-sm text-slate-800">{s.text}</p>
            <Link to={`/app/documents/${s.id}`} className="mt-2 block text-xs font-medium text-brand-700 hover:underline">
              {s.title}
            </Link>
          </div>
        ))}
      </div>
      <div className="mt-3">
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
          <div className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500" style={{ width: percent(item.similarity) }} />
        </div>
      </div>
      <p className="mt-3 text-sm text-slate-600">
        <span className="font-medium text-slate-700">{t('Explanation:')} </span>
        {item.explanation}
      </p>
      <div className="mt-4">
        <FindingButtons status={item.status} {...actions} />
      </div>
    </div>
  );
}
