import type { ReactNode } from 'react';
import { useT } from '@/i18n/I18nContext';
import { cn, titleCase } from '@/lib/utils';
import type { Severity } from '@/types';

type Tone = 'gray' | 'brand' | 'green' | 'yellow' | 'orange' | 'red' | 'teal' | 'blue';

const tones: Record<Tone, string> = {
  gray: 'bg-slate-100 text-slate-700 ring-slate-200',
  brand: 'bg-brand-50 text-brand-700 ring-brand-200',
  green: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  yellow: 'bg-amber-50 text-amber-700 ring-amber-200',
  orange: 'bg-orange-50 text-orange-700 ring-orange-200',
  red: 'bg-rose-50 text-rose-700 ring-rose-200',
  teal: 'bg-accent-50 text-accent-700 ring-accent-200',
  blue: 'bg-sky-50 text-sky-700 ring-sky-200',
};

export function Badge({ tone = 'gray', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset',
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

const severityTone: Record<Severity, Tone> = { low: 'green', medium: 'yellow', high: 'orange', critical: 'red' };

export function SeverityBadge({ severity }: { severity: Severity }) {
  const t = useT();
  return (
    <Badge tone={severityTone[severity]}>
      <span
        className={cn('h-1.5 w-1.5 rounded-full', {
          'bg-emerald-500': severity === 'low',
          'bg-amber-500': severity === 'medium',
          'bg-orange-500': severity === 'high',
          'bg-rose-500': severity === 'critical',
        })}
      />
      {t(titleCase(severity))}
    </Badge>
  );
}

const statusTone: Record<string, Tone> = {
  active: 'green',
  outdated: 'red',
  archived: 'gray',
  open: 'orange',
  resolved: 'green',
  dismissed: 'gray',
  pending: 'yellow',
  in_progress: 'blue',
  completed: 'green',
  new: 'brand',
  contacted: 'blue',
  closed: 'gray',
  error: 'red',
  paused: 'gray',
};

export function StatusBadge({ status }: { status: string }) {
  const t = useT();
  return <Badge tone={statusTone[status] ?? 'gray'}>{t(titleCase(status))}</Badge>;
}
