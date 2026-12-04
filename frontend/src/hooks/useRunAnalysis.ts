import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api';
import { toast } from '@/components/ui';
import { translate, useT, type TFunction } from '@/i18n/I18nContext';
import type { AnalysisResult } from '@/types';

/** Summary shown after an analysis run. Pass `t` from useT() to get it in the selected language. */
export function describeAnalysis(r: AnalysisResult, t: TFunction = (text, vars) => translate('en', text, vars)): string {
  return t('Analysed {documents} document(s): {outdated} outdated, {conflicts} conflicts, {dependencies} dependencies ({seconds}s).', {
    documents: r.documents_analyzed,
    outdated: r.outdated_found,
    conflicts: r.conflicts_found,
    dependencies: r.dependencies_found,
    seconds: (r.duration_ms / 1000).toFixed(1),
  });
}

/** Runs the full AI analysis and refreshes every cached query afterwards. */
export function useRunAnalysis() {
  const qc = useQueryClient();
  const t = useT();
  return useMutation({
    mutationFn: api.runAnalysis,
    onSuccess: (r) => {
      toast.success(describeAnalysis(r, t));
      void qc.invalidateQueries();
    },
    onError: (e) => toast.fromError(e),
  });
}
