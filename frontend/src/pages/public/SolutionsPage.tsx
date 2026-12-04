import { useT } from '@/i18n/I18nContext';
import { SOLUTIONS } from './content';
import { CtaBand, FeatureCard, PageHero } from './shared';

export default function SolutionsPage() {
  const t = useT();
  return (
    <>
      <PageHero
        eyebrow={t('Solutions')}
        title={t('One source of truth for every team')}
        subtitle={t('Each department owns different knowledge. OBKDS keeps all of it current and consistent.')}
      />
      <section className="container-page grid gap-6 py-20 sm:grid-cols-2 lg:grid-cols-3">
        {SOLUTIONS.map((s) => (
          <FeatureCard key={s.title} icon={s.icon} title={t(s.title)}>
            {t(s.text)}
          </FeatureCard>
        ))}
      </section>
      <CtaBand />
    </>
  );
}
