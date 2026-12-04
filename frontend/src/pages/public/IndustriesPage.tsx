import { useT } from '@/i18n/I18nContext';
import { INDUSTRIES } from './content';
import { CtaBand, FeatureCard, PageHero } from './shared';

export default function IndustriesPage() {
  const t = useT();
  return (
    <>
      <PageHero
        eyebrow={t('Industries')}
        title={t('Where outdated knowledge costs the most')}
        subtitle={t('Regulated and fast-changing industries rely on accurate procedures every day.')}
      />
      <section className="container-page grid gap-6 py-20 sm:grid-cols-2 lg:grid-cols-3">
        {INDUSTRIES.map((s) => (
          <FeatureCard key={s.title} icon={s.icon} title={t(s.title)}>
            {t(s.text)}
          </FeatureCard>
        ))}
      </section>
      <CtaBand />
    </>
  );
}
