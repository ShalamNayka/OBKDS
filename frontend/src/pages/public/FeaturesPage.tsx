import { CheckCircle2 } from 'lucide-react';
import { useT } from '@/i18n/I18nContext';
import { FEATURES } from './content';
import { CtaBand, PageHero } from './shared';

const DETAILS: Record<string, string[]> = {
  'Outdated information detection': ['Numeric change detection (amounts, %, durations)', 'Date and deadline comparison', 'Explicit markers like "deprecated" or "superseded"', 'Stale document ageing'],
  'Conflict detection': ['Semantic similarity with Sentence Transformers', 'Policy polarity checks (allowed vs not allowed)', 'Similarity score and plain-language explanation'],
  'Dependency mapping': ['Reference detection by document title', 'Content reuse via near-duplicate passages', 'Interactive graph with impact analysis'],
  'Risk analysis': ['0–100 risk score per document', 'Department-level risk heat', 'Explainable risk factors'],
};

export default function FeaturesPage() {
  const t = useT();
  return (
    <>
      <PageHero
        eyebrow={t('Features')}
        title={t('A complete toolkit for knowledge accuracy')}
        subtitle={t('Detection, explanation, impact analysis and remediation — connected in one platform.')}
      />
      <section className="container-page space-y-6 py-20">
        {FEATURES.map((f, i) => (
          <div key={f.title} className="grid items-center gap-8 rounded-2xl border border-slate-200 bg-white p-8 md:grid-cols-[auto,1fr,1fr]">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-600 to-accent-500 text-white">
              <f.icon className="h-7 w-7" />
            </span>
            <div>
              <p className="text-xs font-semibold text-slate-400">0{i + 1}</p>
              <h3 className="text-xl font-semibold text-slate-900">{t(f.title)}</h3>
              <p className="mt-2 text-sm leading-6 text-slate-600">{t(f.text)}</p>
            </div>
            <ul className="space-y-2">
              {(DETAILS[f.title] ?? ['Connected to every other module', 'Role-based permissions', 'Recorded in the audit log']).map((d) => (
                <li key={d} className="flex gap-2 text-sm text-slate-700">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-accent-500" /> {t(d)}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>
      <CtaBand />
    </>
  );
}
