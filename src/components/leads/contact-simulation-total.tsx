'use client';

import { useLocale, useTranslations } from 'next-intl';

import type { ContactListSimulation } from '@/lib/leads/contact-list-simulations';
import { formatExpenseValue } from '@/lib/leads/contact-simulations';

export function ContactSimulationColumnHeader() {
  const t = useTranslations('LeadSimulations');
  return t('contactColumn');
}

/** Total of the contact's latest simulation, or a dash when there is none. */
export function ContactSimulationTotal({
  simulation,
}: {
  simulation: ContactListSimulation | null;
}) {
  const t = useTranslations('LeadSimulations');
  const locale = useLocale();
  if (!simulation) {
    return <span className="text-muted-foreground">—</span>;
  }

  return (
    <a
      href={`/leads/${encodeURIComponent(simulation.code)}`}
      className="text-primary text-sm underline-offset-4 hover:underline"
      onClick={(event) => event.stopPropagation()}
    >
      {t('total')} {formatExpenseValue(simulation.totalCents, locale)}
    </a>
  );
}
