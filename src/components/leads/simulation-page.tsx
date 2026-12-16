'use client';

import { useTranslations } from 'next-intl';

import { SimulationExpanded } from '@/components/leads/contact-simulations-panel';
import type { ContactSimulation } from '@/lib/leads/contact-simulations';

export function SimulationPage({
  simulation,
  contactId,
}: {
  simulation: ContactSimulation;
  contactId: string | null;
}) {
  const t = useTranslations('LeadSimulations');

  return (
    <section className="mx-auto flex w-full max-w-5xl flex-col gap-4 p-6">
      <a
        href="/simulations"
        className="text-primary w-fit text-sm underline-offset-4 hover:underline"
      >
        {t('backToSimulations')}
      </a>
      <SimulationExpanded
        simulation={simulation}
        includeTime
        showPageLink={false}
      />
      {contactId ? (
        <a
          href={`/contacts?contact=${encodeURIComponent(contactId)}`}
          className="text-primary w-fit text-sm underline-offset-4 hover:underline"
        >
          {t('viewContact')}
        </a>
      ) : (
        <p className="text-muted-foreground w-fit text-sm">
          {t('contactDeleted')}
        </p>
      )}
    </section>
  );
}
