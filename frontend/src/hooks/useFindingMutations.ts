import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api';
import { toast } from '@/components/ui';
import { useT } from '@/i18n/I18nContext';
import type { FindingStatus } from '@/types';

/** Mutations to resolve / dismiss / reopen findings. Refreshes related lists afterwards. */
export function useFindingMutations() {
  const t = useT();
  const qc = useQueryClient();
  // One full sentence per status so every language can phrase it naturally.
  const findingMsg: Record<FindingStatus, string> = {
    open: t('Finding marked open.'),
    resolved: t('Finding marked resolved.'),
    dismissed: t('Finding marked dismissed.'),
  };
  const conflictMsg: Record<FindingStatus, string> = {
    open: t('Conflict marked open.'),
    resolved: t('Conflict marked resolved.'),
    dismissed: t('Conflict marked dismissed.'),
  };
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['outdated'] });
    void qc.invalidateQueries({ queryKey: ['conflicts'] });
    void qc.invalidateQueries({ queryKey: ['document'] });
    void qc.invalidateQueries({ queryKey: ['documents'] });
    void qc.invalidateQueries({ queryKey: ['dashboard'] });
    void qc.invalidateQueries({ queryKey: ['risk'] });
  };
  const outdated = useMutation({
    mutationFn: ({ id, status }: { id: number; status: FindingStatus }) => api.outdated.update(id, status),
    onSuccess: (r) => {
      toast.success(findingMsg[r.status] ?? `Finding marked ${r.status}.`);
      refresh();
    },
    onError: (e) => toast.fromError(e),
  });
  const conflict = useMutation({
    mutationFn: ({ id, status }: { id: number; status: FindingStatus }) => api.conflicts.update(id, status),
    onSuccess: (r) => {
      toast.success(conflictMsg[r.status] ?? `Conflict marked ${r.status}.`);
      refresh();
    },
    onError: (e) => toast.fromError(e),
  });
  return { outdated, conflict };
}
