'use client';

import { Fragment, useEffect, useState } from 'react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';

import { createClient } from '@/lib/supabase/client';
import { INSTALLMENT_PERIODICITY } from '@/lib/leads/simulation-payload';
import {
  formatExpenseValue,
  loadContactSimulations,
  type ContactSimulation,
  type ContactSimulationExpense,
  type ContactSimulationOrigin,
} from '@/lib/leads/contact-simulations';

const ORIGIN_FIELDS = [
  ['source', 'utmSource'],
  ['medium', 'utmMedium'],
  ['campaign', 'utmCampaign'],
  ['term', 'utmTerm'],
  ['content', 'utmContent'],
  ['referrer', 'referrer'],
  ['page', 'landingPath'],
] as const;

export function ContactSimulationsPanel({
  simulations,
}: {
  simulations: readonly ContactSimulation[];
}) {
  const t = useTranslations('LeadSimulations');
  const format = useFormatter();
  const locale = useLocale();
  if (simulations.length === 0) return null;

  return (
    <section className="border-border/50 max-h-80 min-w-0 overflow-y-auto border-b px-4 py-3">
      <h3 className="text-muted-foreground text-xs font-medium">
        {t('title')}
      </h3>
      <ul className="mt-2 space-y-2">
        {simulations.map((simulation) => {
          const submitted = new Date(simulation.submittedAt);
          const dateLabel = Number.isNaN(submitted.getTime())
            ? simulation.submittedAt
            : format.dateTime(submitted, { dateStyle: 'medium' });
          const expenses = [...simulation.expenses].sort(
            (a, b) => a.position - b.position
          );
          return (
            <li
              key={simulation.id}
              className="border-border bg-muted/50 rounded-lg border p-3"
            >
              <div className="flex items-baseline justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-foreground font-mono text-sm font-medium">
                    {simulation.code}
                  </p>
                  <p className="text-muted-foreground text-xs">
                    {t('codeHint', { code: simulation.code })}
                  </p>
                </div>
                <time
                  dateTime={simulation.submittedAt}
                  className="text-muted-foreground text-xs"
                >
                  {dateLabel}
                </time>
              </div>
              {simulation.belongsToAnotherContact ? (
                <p className="text-muted-foreground mt-1 text-xs">
                  {t('anotherContact')}
                </p>
              ) : null}
              {expenses.length > 0 && (
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full min-w-[36rem] text-left text-xs">
                    <thead>
                      <tr className="text-muted-foreground">
                        <th className="pr-2 font-medium">{t('category')}</th>
                        <th className="pr-2 font-medium">{t('supplier')}</th>
                        <th className="pr-2 font-medium">{t('value')}</th>
                        <th className="pr-2 font-medium">{t('periodicity')}</th>
                        <th className="pr-2 font-medium">
                          {t('installments')}
                        </th>
                        <th className="font-medium">{t('renewal')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {expenses.map((expense) => (
                        <tr key={expense.position} className="text-foreground">
                          <td className="py-1 pr-2">{expense.category}</td>
                          <td className="py-1 pr-2">{expense.supplier}</td>
                          <td className="py-1 pr-2">
                            {formatExpenseValue(expense.valueCents, locale)}
                          </td>
                          <td className="py-1 pr-2">{expense.periodicity}</td>
                          <td className="py-1 pr-2">
                            {installmentCount(expense)}
                          </td>
                          <td className="py-1">{expense.renewal}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <p className="text-muted-foreground mt-2 text-[10px] font-medium tracking-wide uppercase">
                {t('typedContact')}
              </p>
              <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5 text-xs">
                <dt className="text-muted-foreground">{t('name')}</dt>
                <dd className="text-foreground">{simulation.contactName}</dd>
                <dt className="text-muted-foreground">{t('company')}</dt>
                <dd className="text-foreground">{simulation.company}</dd>
                <dt className="text-muted-foreground">{t('email')}</dt>
                <dd className="text-foreground">{simulation.email}</dd>
                <dt className="text-muted-foreground">{t('phone')}</dt>
                <dd className="text-foreground">{simulation.phone}</dd>
              </dl>
              <OriginDetails origin={simulation.origin} />
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function ContactSimulations({ contactId }: { contactId: string }) {
  const [loaded, setLoaded] = useState<{
    contactId: string;
    simulations: readonly ContactSimulation[];
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadContactSimulations(createClient(), contactId).then((rows) => {
      if (!cancelled) setLoaded({ contactId, simulations: rows });
    });
    return () => {
      cancelled = true;
    };
  }, [contactId]);

  const simulations =
    loaded?.contactId === contactId ? loaded.simulations : null;
  if (!simulations || simulations.length === 0) return null;
  return <ContactSimulationsPanel simulations={simulations} />;
}

function OriginDetails({ origin }: { origin: ContactSimulationOrigin }) {
  const t = useTranslations('LeadSimulations');
  const rows = ORIGIN_FIELDS.flatMap(([label, key]) => {
    const value = origin[key];
    return value ? [{ label, value }] : [];
  });

  return (
    <div className="mt-2">
      <p className="text-muted-foreground text-[10px] font-medium tracking-wide uppercase">
        {t('origin')}
      </p>
      {rows.length === 0 ? (
        <p className="text-muted-foreground mt-1 text-xs">
          {t('originMissing')}
        </p>
      ) : (
        <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5 text-xs">
          {rows.map((row) => (
            <Fragment key={row.label}>
              <dt className="text-muted-foreground">{t(row.label)}</dt>
              <dd
                className="text-foreground min-w-0 truncate"
                title={row.value}
              >
                {row.value}
              </dd>
            </Fragment>
          ))}
        </dl>
      )}
    </div>
  );
}

function installmentCount(expense: ContactSimulationExpense): string {
  if (
    expense.periodicity === INSTALLMENT_PERIODICITY &&
    expense.installments != null
  ) {
    return String(expense.installments);
  }
  return '—';
}
