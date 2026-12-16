'use client';

import { Fragment, useEffect, useState } from 'react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { createClient } from '@/lib/supabase/client';
import { simulationAnnualCents } from '@/lib/leads/annual-total';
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
  if (simulations.length === 0) return null;

  return (
    <section className="border-border/50 max-h-80 min-w-0 overflow-y-auto border-b px-4 py-3">
      <h3 className="text-muted-foreground text-xs font-medium">
        {t('title')}
      </h3>
      <ul className="mt-2 space-y-2">
        {simulations.map((simulation) => (
          <SimulationCard key={simulation.id} simulation={simulation} />
        ))}
      </ul>
    </section>
  );
}

export const simulationDialogClassName =
  'max-sm:top-0! max-sm:left-0! max-sm:h-dvh! max-sm:max-h-none! max-sm:w-full! max-sm:max-w-none! max-sm:translate-none! max-sm:overflow-x-hidden! max-sm:overflow-y-auto! max-sm:rounded-none! sm:max-h-[90vh] sm:max-w-5xl sm:overflow-y-auto';

export function SimulationExpanded({
  simulation,
  includeTime = false,
  showPageLink = true,
}: {
  simulation: ContactSimulation;
  includeTime?: boolean;
  showPageLink?: boolean;
}) {
  const format = useFormatter();
  const locale = useLocale();
  const { dateLabel, expenses } = simulationPresentation(simulation, (date) =>
    format.dateTime(
      date,
      includeTime
        ? { dateStyle: 'medium', timeStyle: 'short' }
        : { dateStyle: 'medium' }
    )
  );

  return (
    <SimulationDetails
      simulation={simulation}
      dateLabel={dateLabel}
      expenses={expenses}
      locale={locale}
      expanded
      showPageLink={showPageLink}
    />
  );
}

export function SimulationCard({
  simulation,
  defaultOpen = false,
}: {
  simulation: ContactSimulation;
  defaultOpen?: boolean;
}) {
  const t = useTranslations('LeadSimulations');
  const format = useFormatter();
  const locale = useLocale();
  const { dateLabel, expenses } = simulationPresentation(simulation, (date) =>
    format.dateTime(date, { dateStyle: 'medium' })
  );

  return (
    <li className="border-border bg-muted/50 relative rounded-lg border p-3">
      <Dialog defaultOpen={defaultOpen}>
        <DialogTrigger
          aria-label={t('openSimulation', { code: simulation.code })}
          className="focus-visible:ring-ring absolute inset-0 z-10 rounded-lg focus-visible:ring-2"
        />
        <DialogContent forceOverlay className={simulationDialogClassName}>
          <DialogHeader>
            <DialogTitle className="sr-only">
              {t('openSimulation', { code: simulation.code })}
            </DialogTitle>
          </DialogHeader>
          <SimulationExpanded simulation={simulation} />
        </DialogContent>
      </Dialog>
      <div className="pointer-events-none">
        <SimulationDetails
          simulation={simulation}
          dateLabel={dateLabel}
          expenses={expenses}
          locale={locale}
          expanded={false}
        />
      </div>
    </li>
  );
}

export function SimulationDetails({
  simulation,
  dateLabel,
  expenses,
  locale,
  expanded,
  showPageLink = true,
}: {
  simulation: ContactSimulation;
  dateLabel: string;
  expenses: readonly ContactSimulationExpense[];
  locale: string;
  expanded: boolean;
  showPageLink?: boolean;
}) {
  const t = useTranslations('LeadSimulations');
  return (
    <>
      <div
        className={
          expanded
            ? 'flex min-w-0 flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-2'
            : 'flex items-baseline justify-between gap-2'
        }
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <p className="text-foreground font-mono text-sm font-medium">
              {simulation.code}
            </p>
            {expanded && showPageLink ? (
              <a
                className="text-primary text-xs underline-offset-4 hover:underline"
                href={`/leads/${encodeURIComponent(simulation.code)}`}
              >
                {t('openSimulationPage')}
              </a>
            ) : null}
          </div>
          <p className="text-muted-foreground text-xs">
            {t.rich('codeHint', {
              code: simulation.code,
              nowrap: (chunks) => (
                <span className="whitespace-nowrap">{chunks}</span>
              ),
            })}
          </p>
        </div>
        <time
          dateTime={simulation.submittedAt}
          className="text-muted-foreground text-xs"
        >
          {dateLabel}
        </time>
      </div>
      {simulation.contactDeleted ? (
        <p className="text-muted-foreground mt-1 text-xs">
          {t('contactDeleted')}
        </p>
      ) : simulation.belongsToAnotherContact ? (
        <p className="text-muted-foreground mt-1 text-xs">
          {t('anotherContact')}
        </p>
      ) : null}
      {expenses.length > 0 && (
        <div
          className={
            expanded
              ? 'mt-2 min-w-0 overflow-x-auto sm:overflow-x-visible'
              : 'mt-2 overflow-x-auto'
          }
        >
          <table
            className={
              expanded
                ? 'w-full text-left text-sm max-sm:min-w-[36rem] sm:min-w-0'
                : 'w-full min-w-[36rem] text-left text-xs'
            }
          >
            <thead>
              <tr className="text-muted-foreground">
                <th className="pr-2 font-medium">{t('category')}</th>
                <th className="pr-2 font-medium">{t('supplier')}</th>
                <th className="pr-2 font-medium">{t('value')}</th>
                <th className="pr-2 font-medium">{t('periodicity')}</th>
                <th className="pr-2 font-medium">{t('installments')}</th>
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
                  <td className="py-1 pr-2">{installmentCount(expense)}</td>
                  <td className="py-1">{expense.renewal}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-foreground mt-2 text-sm font-medium">
        {t('total')}{' '}
        {formatExpenseValue(simulationAnnualCents(expenses), locale)}
      </p>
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
    </>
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

function simulationPresentation(
  simulation: ContactSimulation,
  formatDate: (date: Date) => string
) {
  const submitted = new Date(simulation.submittedAt);
  return {
    dateLabel: Number.isNaN(submitted.getTime())
      ? simulation.submittedAt
      : formatDate(submitted),
    expenses: [...simulation.expenses].sort((a, b) => a.position - b.position),
  };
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
