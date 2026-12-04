import { Database, KeyRound, Lock, ScrollText, Server, UserCheck } from 'lucide-react';
import { useT } from '@/i18n/I18nContext';
import { CtaBand, FeatureCard, PageHero } from './shared';

const ITEMS = [
  { icon: KeyRound, title: 'Secure authentication', text: 'Passwords are hashed with bcrypt and sessions use signed, expiring JSON Web Tokens.' },
  { icon: UserCheck, title: 'Role-based access', text: 'Admin, manager, analyst and viewer roles control who can upload, analyse and change findings.' },
  { icon: ScrollText, title: 'Full audit trail', text: 'Every login, upload, analysis, status change and deletion is recorded with user and timestamp.' },
  { icon: Server, title: 'Self-hosted AI', text: 'Embedding models run inside your own containers — documents are never sent to external AI APIs.' },
  { icon: Database, title: 'Data in your database', text: 'All content and vectors live in your PostgreSQL instance with pgvector.' },
  { icon: Lock, title: 'Integration keys', text: 'External systems push content with per-integration secret keys that can be revoked at any time.' },
];

export default function SecurityPage() {
  const t = useT();
  return (
    <>
      <PageHero
        eyebrow={t('Security')}
        title={t('Your knowledge stays yours')}
        subtitle={t('Built with security and governance in mind from the first line of code.')}
      />
      <section className="container-page grid gap-6 py-20 sm:grid-cols-2 lg:grid-cols-3">
        {ITEMS.map((s) => (
          <FeatureCard key={s.title} icon={s.icon} title={t(s.title)}>
            {t(s.text)}
          </FeatureCard>
        ))}
      </section>
      <CtaBand />
    </>
  );
}
