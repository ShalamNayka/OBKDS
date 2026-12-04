import { useT } from '@/i18n/I18nContext';
import { WORKFLOW } from './content';
import { CtaBand, PageHero } from './shared';

const TECH = [
  ['Text extraction', 'PyMuPDF reads PDFs, python-docx reads Word files, plain text is read directly.'],
  ['Chunking', 'Text is split into sentences and short passages so each statement can be compared on its own.'],
  ['Embeddings', 'A Sentence-Transformers model (all-MiniLM-L6-v2) turns each passage into a 384-number vector stored in PostgreSQL with pgvector.'],
  ['Fact extraction', 'Regular expressions and rules extract amounts, percentages, durations, dates and counts with their subject.'],
  ['Comparison', 'Similar passages from different documents are compared: different numbers or dates → change; opposite rules → policy conflict.'],
  ['Newer vs older', 'The effective date (or version, or upload date) decides which statement is current and which is outdated.'],
];

export default function HowItWorksPage() {
  const t = useT();
  return (
    <>
      <PageHero
        eyebrow={t('How it works')}
        title={t('Explainable AI, step by step')}
        subtitle={t('Every finding shows the old statement, the current statement and why the system believes they differ.')}
      />
      <section className="container-page py-20">
        <ol className="relative mx-auto max-w-3xl border-l-2 border-brand-100 pl-8">
          {WORKFLOW.map((s, i) => (
            <li key={s.title} className="mb-12 last:mb-0">
              <span className="absolute -left-[18px] flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-brand-600 to-accent-500 text-sm font-bold text-white">
                {i + 1}
              </span>
              <h3 className="text-lg font-semibold text-slate-900">{t(s.title)}</h3>
              <p className="mt-1 text-slate-600">{t(s.text)}</p>
            </li>
          ))}
        </ol>
      </section>
      <section className="bg-slate-50 py-20">
        <div className="container-page">
          <h2 className="text-center text-2xl font-bold text-slate-900">{t('Under the hood')}</h2>
          <div className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {TECH.map(([name, d]) => (
              <div key={name} className="rounded-xl border border-slate-200 bg-white p-6">
                <h3 className="font-semibold text-slate-900">{t(name)}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">{t(d)}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
      <CtaBand />
    </>
  );
}
