import { Eye, Lightbulb, Target } from 'lucide-react';
import { HowObkdsWorksSection } from './HowObkdsWorksSection';
import { useT } from '@/i18n/I18nContext';
import { CtaBand, FeatureCard, PageHero } from './shared';

export default function AboutPage() {
  const t = useT();
  return (
    <>
      <PageHero
        eyebrow={t('About')}
        title={t('Why we built OBKDS')}
        subtitle={t('Organizations update their rules constantly — but old versions keep living in documents, FAQs and training material.')}
      />
      <section className="container-page grid gap-12 py-20 lg:grid-cols-2">
        <div className="space-y-4 text-slate-600">
          <h2 className="text-2xl font-bold text-slate-900">{t('The problem')}</h2>
          <p>
            {t(
              'When a refund window, an approval limit or a safety procedure changes, the new policy is published — but the old statement stays in a support FAQ, an onboarding deck and a dozen emails. Employees keep using it without knowing.',
            )}
          </p>
          <p>
            {t(
              'The result is wrong decisions, unhappy customers, compliance risk and confusion between departments. Manual reviews are slow and rarely complete.',
            )}
          </p>
          <p>
            {t(
              'OBKDS (Outdated Business Knowledge Detection System) uses open-source natural language processing to find those stale statements automatically, explain why they are outdated, show who is affected and track the fix.',
            )}
          </p>
        </div>
        <div className="grid gap-4">
          <FeatureCard icon={Target} title={t('Mission')}>{t('Help organizations make every decision on current, consistent knowledge.')}</FeatureCard>
          <FeatureCard icon={Eye} title={t('Vision')}>{t('A world where policy changes reach every document, team and customer instantly.')}</FeatureCard>
          <FeatureCard icon={Lightbulb} title={t('Approach')}>{t('Explainable, self-hosted AI combined with clear workflows and accountability.')}</FeatureCard>
        </div>
      </section>
      <HowObkdsWorksSection />
      <CtaBand />
    </>
  );
}
