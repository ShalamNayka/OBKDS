import { Select } from '@/components/ui';
import { useT } from '@/i18n/I18nContext';

export function FindingFilters({
  status,
  severity,
  onStatus,
  onSeverity,
}: {
  status: string;
  severity: string;
  onStatus: (v: string) => void;
  onSeverity: (v: string) => void;
}) {
  const t = useT();
  return (
    <div className="grid grid-cols-2 gap-3 sm:w-96">
      <Select
        aria-label={t('Status filter')}
        value={status}
        onChange={(e) => onStatus(e.target.value)}
        placeholder="All statuses"
        options={[
          { value: 'open', label: t('Open') },
          { value: 'resolved', label: t('Resolved') },
          { value: 'dismissed', label: t('Dismissed') },
        ]}
      />
      <Select
        aria-label={t('Severity filter')}
        value={severity}
        onChange={(e) => onSeverity(e.target.value)}
        placeholder="All severities"
        options={[
          { value: 'critical', label: t('Critical') },
          { value: 'high', label: t('High') },
          { value: 'medium', label: t('Medium') },
          { value: 'low', label: t('Low') },
        ]}
      />
    </div>
  );
}
