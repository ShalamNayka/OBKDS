import { useT } from '@/i18n/I18nContext';
import { Loader2 } from 'lucide-react';

export function Spinner({ label }: { label?: string }) {
  const t = useT();
  return (
    <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500" role="status">
      <Loader2 className="h-5 w-5 animate-spin text-brand-600" aria-hidden />
      <span>{label ?? t('Loading…')}</span>
    </div>
  );
}
