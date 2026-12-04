import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronDown, CheckCircle2, FileText, AlertTriangle, GitCompareArrows, Gauge, PlayCircle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useT } from '@/i18n/I18nContext';
import { BENEFITS, FAQS, FEATURES, INDUSTRIES, WORKFLOW } from './content';
import { CtaBand, FeatureCard, SectionTitle } from './shared';

/** A styled mock of the dashboard built from plain elements (no screenshot image). */
function DashboardPreview() {
  const t = useT();
  const bars = [62, 40, 78, 30, 55, 85, 46];
  return (
    <div className="relative mx-auto mt-16 max-w-5xl">
      <div className="absolute -inset-4 -z-10 rounded-[2rem] bg-gradient-to-r from-brand-500/20 via-accent-400/20 to-brand-500/20 blur-2xl" />
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center gap-2 border-b border-slate-100 bg-slate-50 px-4 py-3">
          <span className="h-3 w-3 rounded-full bg-rose-400" />
          <span className="h-3 w-3 rounded-full bg-amber-400" />
          <span className="h-3 w-3 rounded-full bg-emerald-400" />
          <span className="ml-3 rounded-md bg-white px-3 py-1 text-xs text-slate-400 ring-1 ring-slate-200">obkds.app/dashboard</span>
        </div>
        <div className="grid gap-4 p-5 sm:grid-cols-4">
          {[
            { label: t('Documents'), value: '248', icon: FileText, c: 'text-brand-600 bg-brand-50' },
            { label: t('Outdated'), value: '37', icon: AlertTriangle, c: 'text-rose-600 bg-rose-50' },
            { label: t('Conflicts'), value: '14', icon: GitCompareArrows, c: 'text-orange-600 bg-orange-50' },
            { label: t('Health score'), value: '82', icon: Gauge, c: 'text-accent-600 bg-accent-50' },
          ].map((k) => (
            <div key={k.label} className="rounded-xl border border-slate-100 p-4 text-left">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">{k.label}</span>
                <span className={cn('rounded-md p-1.5', k.c)}>
                  <k.icon className="h-3.5 w-3.5" />
                </span>
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900">{k.value}</p>
            </div>
          ))}
          <div className="rounded-xl border border-slate-100 p-4 text-left sm:col-span-2">
            <p className="text-xs font-semibold text-slate-700">{t('Findings by department')}</p>
            <div className="mt-4 flex h-28 items-end gap-2">
              {bars.map((h, i) => (
                <div key={i} className="flex-1 rounded-t-md bg-gradient-to-t from-brand-600 to-accent-400" style={{ height: `${h}%` }} />
              ))}
            </div>
          </div>
          <div className="space-y-2 rounded-xl border border-slate-100 p-4 text-left sm:col-span-2">
            <p className="text-xs font-semibold text-slate-700">{t('Latest outdated statements')}</p>
            {[
              [t('Refunds accepted within 30 days'), t('Now 14 days · Refund Policy v3'), 'bg-rose-500'],
              [t('Travel meal allowance is $50/day'), t('Now $75/day · Travel Policy 2025'), 'bg-orange-500'],
              [t('VPN required for remote access'), t('Superseded by Zero-Trust SOP'), 'bg-amber-500'],
            ].map(([a, b, dot]) => (
              <div key={a} className="flex items-start gap-2 rounded-lg bg-slate-50 p-2.5">
                <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', dot)} />
                <div>
                  <p className="text-xs font-medium text-slate-800 line-through decoration-rose-400">{a}</p>
                  <p className="text-[11px] text-slate-500">{b}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function Faq() {
  const t = useT();
  const [open, setOpen] = useState<number | null>(0);
  return (
    <div className="mx-auto mt-12 max-w-3xl divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white">
      {FAQS.map((f, i) => (
        <div key={f.q}>
          <button
            className="flex w-full items-center justify-between gap-4 px-6 py-5 text-left"
            onClick={() => setOpen(open === i ? null : i)}
            aria-expanded={open === i}
          >
            <span className="text-sm font-semibold text-slate-900">{t(f.q)}</span>
            <ChevronDown className={cn('h-5 w-5 shrink-0 text-slate-400 transition-transform', open === i && 'rotate-180')} />
          </button>
          {open === i && <p className="px-6 pb-5 text-sm leading-6 text-slate-600">{t(f.a)}</p>}
        </div>
      ))}
    </div>
  );
}

export default function HomePage() {
  const t = useT();
  // Sentences with a bold part: translate the whole sentence, then split it around {days}.
  const [oldPre, oldPost] = t('Customers can return products within {days} of delivery.').split('{days}');
  const [newPre, newPost] = t('Returns are accepted within {days} of delivery.').split('{days}');
  return (
    <>
      {/* Hero */}
      <section className="hero-grid relative overflow-hidden bg-gradient-to-b from-brand-50 via-white to-white">
        <div className="container-page pb-20 pt-16 text-center sm:pt-24">
          <Link to="/how-it-works" className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-white px-3 py-1 text-xs font-medium text-brand-700 shadow-sm">
            <span className="rounded-full bg-accent-500 px-2 py-0.5 text-[10px] font-bold uppercase text-white">{t('New')}</span>
            {t('AI-powered knowledge verification')}
            <ArrowRight className="h-3 w-3" />
          </Link>
          <h1 className="mx-auto mt-6 max-w-4xl text-4xl font-extrabold tracking-tight text-slate-900 sm:text-6xl">
            {t('Your business knowledge changes.')}{' '}
            <span className="bg-gradient-to-r from-brand-600 to-accent-500 bg-clip-text text-transparent">{t('Is your organization keeping up?')}</span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg leading-8 text-slate-600">
            {t(
              'Detect outdated business information, identify conflicting knowledge and understand which documents and departments are affected before incorrect information creates business problems.',
            )}
          </p>
          <div className="mt-10 flex flex-col justify-center gap-3 sm:flex-row">
            <Link to="/register" className="inline-flex items-center justify-center gap-2 rounded-lg bg-brand-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-brand-600/20 hover:bg-brand-700">
              {t('Get Started')} <ArrowRight className="h-4 w-4" />
            </Link>
            <Link to="/demo" className="inline-flex items-center justify-center gap-2 rounded-lg bg-white px-6 py-3 text-sm font-semibold text-slate-800 ring-1 ring-inset ring-slate-300 hover:bg-slate-50">
              <PlayCircle className="h-4 w-4 text-brand-600" /> {t('Request Demo')}
            </Link>
          </div>
          <p className="mt-4 text-xs text-slate-500">{t('Self-hosted · Open-source AI · No document data leaves your server')}</p>
          <DashboardPreview />
        </div>
      </section>

      {/* Problem strip */}
      <section className="border-y border-slate-100 bg-slate-50">
        <div className="container-page grid gap-6 py-12 sm:grid-cols-2 lg:grid-cols-4">
          {/* 'Open' (as in open source) is kept as-is: the shared 'Open' key means an open status */}
          {BENEFITS.map((b) => (
            <div key={b.label} className="text-center">
              <p className="text-3xl font-extrabold text-brand-700">{b.value === 'Open' ? b.value : t(b.value)}</p>
              <p className="mt-1 text-sm text-slate-600">{t(b.label)}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Features */}
      <section className="container-page py-24">
        <SectionTitle
          eyebrow={t('Platform')}
          title={t('Everything you need to keep knowledge correct')}
          subtitle={t('From the first upload to the final fix, OBKDS connects detection, impact analysis and remediation in one place.')}
        />
        <div className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((f) => (
            <FeatureCard key={f.title} icon={f.icon} title={t(f.title)}>
              {t(f.text)}
            </FeatureCard>
          ))}
        </div>
      </section>

      {/* Workflow */}
      <section className="theme-fixed bg-slate-950 py-24 text-white">
        <div className="container-page">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-sm font-semibold uppercase tracking-wider text-accent-400">{t('AI workflow')}</p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">{t('From documents to decisions in six steps')}</h2>
          </div>
          <ol className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {WORKFLOW.map((s, i) => (
              <li key={s.title} className="relative rounded-2xl border border-white/10 bg-white/5 p-6">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-accent-500 text-sm font-bold">
                  {i + 1}
                </span>
                <h3 className="mt-4 font-semibold">{t(s.title)}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-400">{t(s.text)}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Industries */}
      <section className="container-page py-24">
        <SectionTitle eyebrow={t('Use cases')} title={t('Built for knowledge-heavy industries')} />
        <div className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {INDUSTRIES.map((f) => (
            <FeatureCard key={f.title} icon={f.icon} title={t(f.title)}>
              {t(f.text)}
            </FeatureCard>
          ))}
        </div>
      </section>

      {/* Benefits */}
      <section className="bg-gradient-to-b from-white to-brand-50/60 py-24">
        <div className="container-page grid items-center gap-12 lg:grid-cols-2">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wider text-accent-600">{t('Benefits')}</p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">{t('Trust every answer your teams give')}</h2>
            <p className="mt-4 text-slate-600">{t("When a policy changes, the old version doesn't disappear — it lives on in FAQs, slides and scripts. OBKDS finds those copies for you.")}</p>
            <ul className="mt-8 space-y-4">
              {[
                'Prevent customer-facing mistakes caused by old prices, windows and terms',
                'Reduce compliance risk with traceable, auditable remediation',
                'Align departments on a single, current version of the truth',
                'Prioritise fixes by business impact, not by guesswork',
              ].map((b) => (
                <li key={b} className="flex gap-3 text-sm text-slate-700">
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-accent-500" /> {t(b)}
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-lift">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t('Example finding')}</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl bg-rose-50 p-4 ring-1 ring-rose-100">
                <p className="text-[11px] font-semibold uppercase text-rose-600">{t('Outdated · Support FAQ (2023)')}</p>
                <p className="mt-2 text-sm text-slate-800">{oldPre}<b>{t('{count} days', { count: 30 })}</b>{oldPost}</p>
              </div>
              <div className="rounded-xl bg-emerald-50 p-4 ring-1 ring-emerald-100">
                <p className="text-[11px] font-semibold uppercase text-emerald-600">{t('Current · Refund Policy v3 (2025)')}</p>
                <p className="mt-2 text-sm text-slate-800">{newPre}<b>{t('{count} days', { count: 14 })}</b>{newPost}</p>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
              <span className="rounded-full bg-rose-100 px-2 py-0.5 font-medium text-rose-700">{t('High severity')}</span>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">{t('Similarity {value}%', { value: 91 })}</span>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">{t('{count} dependent documents', { count: 3 })}</span>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="container-page py-24">
        <SectionTitle eyebrow={t('FAQ')} title={t('Frequently asked questions')} />
        <Faq />
      </section>

      <CtaBand />
    </>
  );
}
