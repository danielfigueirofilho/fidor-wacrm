'use client';

import { useLocale, useTranslations } from 'next-intl';

import { SimulationExpanded } from '@/components/leads/contact-simulations-panel';
import {
  formatExpenseValue,
  type ContactSimulation,
} from '@/lib/leads/contact-simulations';

export function SimulationPage({
  simulation,
  contactId,
}: {
  simulation: ContactSimulation;
  contactId: string;
}) {
  const t = useTranslations('LeadSimulations');
  const locale = useLocale();
  const totalCents = simulation.expenses.reduce(
    (sum, expense) => sum + expense.valueCents,
    0
  );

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
      <p className="text-foreground text-sm font-medium">
        {t('total')} {formatExpenseValue(totalCents, locale)}
      </p>
      <a
        href={`/contacts?contact=${encodeURIComponent(contactId)}`}
        className="text-primary w-fit text-sm underline-offset-4 hover:underline"
      >
        {t('viewContact')}
      </a>
    </section>
  );
}
