import { useState, type FormEvent } from 'react';
import { CheckCircle2, Clock, ShieldCheck, Sparkles } from 'lucide-react';
import { api, type DemoRequestInput } from '@/api';
import { Button, Input, Select, Textarea } from '@/components/ui';
import { LIMITS } from '@/lib/validation';
import { useFormValidation } from '@/lib/useFormValidation';
import { useT } from '@/i18n/I18nContext';
import { COMPANY_SIZES, JOB_DOMAINS, validateDemo } from './demoValidation';

const EMPTY: DemoRequestInput = { full_name: '', email: '', company: '', job_role: '', company_size: '', message: '' };

const SUBMIT_ONLY = { submitOnly: ['job_role', 'company_size'] as (keyof DemoRequestInput)[] };

export default function DemoPage() {
  const t = useT();
  // option values stay in English (the backend validates them); only the labels are translated
  const DOMAINS = JOB_DOMAINS.map((d) => ({ value: d, label: t(d) }));
  const SIZES = COMPANY_SIZES.map((s) => ({ value: s, label: t('{size} employees', { size: s }) }));
  const [values, setValues] = useState<DemoRequestInput>(EMPTY);
  // dropdowns are only checked on submit; text fields on blur and submit
  const { errors, onChange, onBlur, validateAll, reset } = useFormValidation(validateDemo, SUBMIT_ONLY);
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const set = (key: keyof DemoRequestInput) => (e: { target: { value: string } }) => {
    const next = { ...values, [key]: e.target.value };
    setValues(next);
    onChange(next);
  };
  const blur = (key: keyof DemoRequestInput) => () => onBlur(key, values);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!validateAll(values)) return;
    setSubmitting(true);
    setServerError(null);
    try {
      await api.public.submitDemo({ ...values, message: values.message?.trim() || undefined });
      setDone(true);
    } catch (err) {
      setServerError(err instanceof Error ? err.message : t('Submission failed'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="hero-grid bg-gradient-to-b from-brand-50 to-white">
      <div className="container-page grid gap-12 py-16 lg:grid-cols-2 lg:py-24">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wider text-brand-600">{t('Request a demo')}</p>
          <h1 className="mt-3 text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">{t('See OBKDS on your own documents')}</h1>
          <p className="mt-5 text-lg leading-8 text-slate-600">
            {t(
              "In a 30-minute session we'll show how OBKDS detects outdated and conflicting statements, maps their impact and turns them into corrective actions.",
            )}
          </p>
          <ul className="mt-10 space-y-5">
            {[
              { icon: Sparkles, title: t('Live AI analysis'), d: t('Watch outdated knowledge get detected in real time.') },
              { icon: Clock, title: t('30 minutes'), d: t('Tailored to your industry and team.') },
              { icon: ShieldCheck, title: t('No data shared'), d: t('Use our sample documents or your own on a private instance.') },
            ].map((i) => (
              <li key={i.title} className="flex gap-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white text-brand-600 shadow-sm ring-1 ring-slate-200">
                  <i.icon className="h-5 w-5" />
                </span>
                <div>
                  <p className="font-semibold text-slate-900">{i.title}</p>
                  <p className="text-sm text-slate-600">{i.d}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-lift sm:p-8">
          {done ? (
            <div className="py-12 text-center" role="status">
              <CheckCircle2 className="mx-auto h-14 w-14 text-accent-500" />
              <h2 className="mt-4 text-2xl font-bold text-slate-900">{t('Thank you, {name}!', { name: values.full_name.split(' ')[0] })}</h2>
              <p className="mt-2 text-slate-600">{t('Your demo request has been received. Our team will contact you at {email}.', { email: values.email })}</p>
              <Button
                variant="secondary"
                className="mt-6"
                onClick={() => {
                  setValues(EMPTY);
                  reset();
                  setDone(false);
                }}
              >
                {t('Submit another request')}
              </Button>
            </div>
          ) : (
            <form onSubmit={onSubmit} noValidate className="space-y-4">
              <h2 className="text-lg font-semibold text-slate-900">{t('Tell us about you')}</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <Input label={t('Full name')} value={values.full_name} onChange={set('full_name')} onBlur={blur('full_name')} error={errors.full_name} maxLength={LIMITS.name.max} autoComplete="name" />
                <Input label={t('Business email')} type="email" value={values.email} onChange={set('email')} onBlur={blur('email')} error={errors.email} autoComplete="email" />
                <Input label={t('Company name')} value={values.company} onChange={set('company')} onBlur={blur('company')} error={errors.company} maxLength={LIMITS.company.max} autoComplete="organization" />
                <Select label={t('Job domain')} value={values.job_role} onChange={set('job_role')} options={DOMAINS} placeholder={t('Select…')} error={errors.job_role} />
              </div>
              <Select label={t('Company size')} value={values.company_size} onChange={set('company_size')} options={SIZES} placeholder={t('Select…')} error={errors.company_size} />
              <Textarea label={t('Message (optional)')} rows={4} value={values.message} onChange={set('message')} onBlur={blur('message')} error={errors.message} maxLength={LIMITS.message.max} placeholder={t('What would you like to see?')} />
              {serverError && (
                <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">
                  {serverError}
                </p>
              )}
              <Button type="submit" size="lg" className="w-full" loading={submitting}>
                {t('Request demo')}
              </Button>
              <p className="text-center text-xs text-slate-500">{t("We'll only use your details to arrange the demo.")}</p>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
