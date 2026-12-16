'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { toast } from 'sonner';

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useAuth } from '@/hooks/use-auth';
import { pageAfterShrink } from '@/lib/contacts/page-bounds';
import { formatExpenseValue } from '@/lib/leads/contact-simulations';
import {
  applySimulationListAction,
  INITIAL_SIMULATION_LIST,
  listAccountSimulations,
  SIMULATION_PAGE_SIZE,
  type AccountSimulationRow,
  type SimulationListAction,
  type SimulationListControls,
  type SimulationSortColumn,
} from '@/lib/leads/simulation-list';
import { createClient } from '@/lib/supabase/client';

function simulationQueryKey(
  accountId: string | null,
  controls: SimulationListControls
): string {
  if (!accountId) return '';
  return [
    accountId,
    controls.search,
    controls.origin,
    controls.from,
    controls.to,
    controls.sort,
    controls.ascending ? 'asc' : 'desc',
    String(controls.page),
  ].join('\0');
}

const COLUMNS: readonly { column: SimulationSortColumn; label: string }[] = [
  { column: 'code', label: 'code' },
  { column: 'submitted_at', label: 'submittedAt' },
  { column: 'contact_name', label: 'contact' },
  { column: 'company', label: 'company' },
  { column: 'total_cents', label: 'total' },
  { column: 'expense_count', label: 'expenses' },
  { column: 'origin_label', label: 'origin' },
];

export function SimulationList({
  rows,
  totalCount,
  controls,
  loading,
  loadFailed,
  onControls,
  onOpen,
}: {
  rows: readonly AccountSimulationRow[];
  totalCount: number;
  controls: SimulationListControls;
  loading: boolean;
  loadFailed: boolean;
  onControls: (action: SimulationListAction) => void;
  onOpen: (code: string) => void;
}) {
  const t = useTranslations('SimulationList');
  const format = useFormatter();
  const locale = useLocale();
  const totalPages = Math.max(1, Math.ceil(totalCount / SIMULATION_PAGE_SIZE));
  const hasActiveQuery =
    controls.search.trim() !== '' ||
    controls.origin.trim() !== '' ||
    controls.from !== '' ||
    controls.to !== '';
  const rangeStart =
    totalCount === 0 ? 0 : controls.page * SIMULATION_PAGE_SIZE + 1;
  const rangeEnd = Math.min(
    (controls.page + 1) * SIMULATION_PAGE_SIZE,
    totalCount
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-foreground text-2xl font-bold">{t('title')}</h1>
        <p className="text-muted-foreground mt-1 text-sm">
          {t('subtitle', { count: totalCount })}
        </p>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        <input
          value={controls.search}
          onChange={(event) =>
            onControls({ type: 'search', value: event.target.value })
          }
          placeholder={t('searchPlaceholder')}
          aria-label={t('searchPlaceholder')}
          className="border-border bg-card text-foreground placeholder:text-muted-foreground h-8 w-full max-w-sm rounded-lg border px-2.5 text-sm"
        />
        <label className="text-muted-foreground flex items-center gap-2 text-sm">
          {t('periodFrom')}
          <input
            type="date"
            value={controls.from}
            onChange={(event) =>
              onControls({
                type: 'period',
                from: event.target.value,
                to: controls.to,
              })
            }
            className="border-border bg-card text-foreground h-8 rounded-lg border px-2.5 text-sm"
          />
        </label>
        <label className="text-muted-foreground flex items-center gap-2 text-sm">
          {t('periodTo')}
          <input
            type="date"
            value={controls.to}
            onChange={(event) =>
              onControls({
                type: 'period',
                from: controls.from,
                to: event.target.value,
              })
            }
            className="border-border bg-card text-foreground h-8 rounded-lg border px-2.5 text-sm"
          />
        </label>
        <input
          value={controls.origin}
          onChange={(event) =>
            onControls({ type: 'origin', value: event.target.value })
          }
          placeholder={t('originPlaceholder')}
          aria-label={t('originPlaceholder')}
          className="border-border bg-card text-foreground placeholder:text-muted-foreground h-8 w-full max-w-xs rounded-lg border px-2.5 text-sm"
        />
        {hasActiveQuery ? (
          <button
            type="button"
            onClick={() => onControls({ type: 'clear' })}
            className="text-muted-foreground hover:text-foreground text-sm"
          >
            {t('clearFilters')}
          </button>
        ) : null}
      </div>

      {loadFailed ? (
        <p className="text-muted-foreground text-sm">{t('loadFailed')}</p>
      ) : loading && rows.length === 0 ? (
        <p className="text-muted-foreground text-sm">{t('loading')}</p>
      ) : (
        <div className="border-border overflow-hidden rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                {COLUMNS.map((item) => {
                  const active = controls.sort === item.column;
                  const direction = controls.ascending
                    ? 'ascending'
                    : 'descending';
                  return (
                    <TableHead
                      key={item.column}
                      aria-sort={active ? direction : 'none'}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          onControls({ type: 'sort', column: item.column })
                        }
                        className="text-muted-foreground hover:text-foreground font-medium"
                      >
                        {t(`columns.${item.label}`)}
                      </button>
                    </TableHead>
                  );
                })}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 ? (
                <TableRow className="hover:bg-transparent">
                  <TableCell
                    colSpan={COLUMNS.length}
                    className="text-muted-foreground py-8 text-center"
                  >
                    {hasActiveQuery ? t('noResults') : t('empty')}
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((row) => {
                  const submitted = new Date(row.submittedAt);
                  const when = Number.isNaN(submitted.getTime())
                    ? row.submittedAt
                    : format.dateTime(submitted, {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      });
                  return (
                    <TableRow
                      key={row.id}
                      data-href={`/leads/${row.code}`}
                      onClick={() => onOpen(row.code)}
                      className="cursor-pointer"
                    >
                      <TableCell>
                        <a
                          href={`/leads/${row.code}`}
                          aria-label={t('openSimulation', { code: row.code })}
                          onClick={(event) => event.stopPropagation()}
                          className="text-primary font-mono font-medium"
                        >
                          {row.code}
                        </a>
                      </TableCell>
                      <TableCell>
                        <time dateTime={row.submittedAt}>{when}</time>
                      </TableCell>
                      <TableCell>
                        {row.contactId ? (
                          <a
                            href={`/contacts?contact=${row.contactId}`}
                            aria-label={t('openContact', {
                              name: row.contactName,
                            })}
                            onClick={(event) => event.stopPropagation()}
                            className="text-primary font-medium"
                          >
                            {row.contactName}
                          </a>
                        ) : (
                          <span className="flex flex-col">
                            <span className="font-medium">
                              {row.contactName}
                            </span>
                            <span className="text-muted-foreground text-xs">
                              {t('contactDeleted')}
                            </span>
                          </span>
                        )}
                      </TableCell>
                      <TableCell>{row.company}</TableCell>
                      <TableCell>
                        {formatExpenseValue(row.totalCents, locale)}
                      </TableCell>
                      <TableCell>
                        <span>{row.expenseCount}</span>
                      </TableCell>
                      <TableCell>{row.originLabel ?? '—'}</TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      )}

      {totalPages > 1 && !loadFailed ? (
        <div className="flex items-center justify-between gap-3">
          <p className="text-muted-foreground text-xs">
            {t('showing', {
              start: rangeStart,
              end: rangeEnd,
              total: totalCount,
            })}
          </p>
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label={t('previousPage')}
              disabled={controls.page <= 0}
              onClick={() =>
                onControls({ type: 'page', page: controls.page - 1 })
              }
              className="border-border text-muted-foreground hover:bg-muted h-7 rounded-lg border px-2 text-sm disabled:opacity-30"
            >
              {t('previousPage')}
            </button>
            <span className="text-muted-foreground px-2 text-xs">
              {t('pageCount', { page: controls.page + 1, total: totalPages })}
            </span>
            <button
              type="button"
              aria-label={t('nextPage')}
              disabled={controls.page >= totalPages - 1}
              onClick={() =>
                onControls({ type: 'page', page: controls.page + 1 })
              }
              className="border-border text-muted-foreground hover:bg-muted h-7 rounded-lg border px-2 text-sm disabled:opacity-30"
            >
              {t('nextPage')}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function SimulationListPage() {
  const t = useTranslations('SimulationList');
  const router = useRouter();
  const { accountId, profileLoading } = useAuth();
  const supabase = createClient();
  const [controls, setControls] = useState(INITIAL_SIMULATION_LIST);
  const [result, setResult] = useState({
    rows: [] as AccountSimulationRow[],
    totalCount: 0,
    error: false,
  });
  const [loading, setLoading] = useState(true);
  const [queryKey, setQueryKey] = useState('');
  const fetchSeq = useRef(0);
  const nextKey = simulationQueryKey(accountId, controls);
  if (nextKey !== queryKey) {
    setQueryKey(nextKey);
    setLoading(Boolean(nextKey));
  }

  useEffect(() => {
    if (!accountId) return;

    const seq = ++fetchSeq.current;
    listAccountSimulations(supabase, {
      accountId,
      search: controls.search,
      origin: controls.origin,
      fromDay: controls.from,
      toDay: controls.to,
      sort: controls.sort,
      ascending: controls.ascending,
      page: controls.page,
      pageSize: SIMULATION_PAGE_SIZE,
    }).then((next) => {
      if (seq !== fetchSeq.current) return;
      const page = pageAfterShrink(
        controls.page,
        next.totalCount,
        SIMULATION_PAGE_SIZE
      );
      if (!next.error && page !== controls.page) {
        setControls((current) =>
          current.page === controls.page ? { ...current, page } : current
        );
        return;
      }
      setResult(next);
      setLoading(false);
      if (next.error) toast.error(t('loadFailed'));
    });
  }, [accountId, controls, supabase, t]);

  const signedOut = !profileLoading && !accountId;

  return (
    <SimulationList
      rows={signedOut ? [] : result.rows}
      totalCount={signedOut ? 0 : result.totalCount}
      controls={controls}
      loading={!signedOut && (profileLoading || loading)}
      loadFailed={!signedOut && result.error}
      onControls={(action) =>
        setControls((current) => applySimulationListAction(current, action))
      }
      onOpen={(code) => router.push(`/leads/${code}`)}
    />
  );
}
