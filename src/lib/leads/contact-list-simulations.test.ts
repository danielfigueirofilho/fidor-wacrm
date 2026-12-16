import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';

import { loadLatestSimulationTotals } from './contact-list-simulations';

interface SummaryRow {
  id: string;
  account_id: string;
  contact_id: string;
  code: string;
  submitted_at: string;
  total_cents: number;
}

interface RecordedQuery {
  table: string;
  select: string | null;
  eq: { column: string; value: unknown }[];
  in: { column: string; value: unknown }[];
  order: { column: string; options: { ascending?: boolean } }[];
}

function fakeDb(rows: SummaryRow[], options?: { error?: boolean }) {
  const queries: RecordedQuery[] = [];
  const db = {
    from(table: string) {
      const query: RecordedQuery = {
        table,
        select: null,
        eq: [],
        in: [],
        order: [],
      };
      queries.push(query);
      const builder = {
        select(columns: string) {
          query.select = columns;
          return builder;
        },
        eq(column: string, value: unknown) {
          query.eq.push({ column, value });
          return builder;
        },
        in(column: string, value: unknown) {
          query.in.push({ column, value });
          return builder;
        },
        order(column: string, options: { ascending?: boolean }) {
          query.order.push({ column, options });
          return builder;
        },
        then(
          resolve: (value: {
            data: SummaryRow[] | null;
            error: { message: string } | null;
          }) => unknown
        ) {
          if (options?.error) {
            return Promise.resolve({
              data: null,
              error: { message: 'read failed' },
            }).then(resolve);
          }
          let data = rows.filter((row) =>
            query.eq.every(
              (filter) =>
                row[filter.column as keyof SummaryRow] === filter.value
            )
          );
          for (const filter of query.in) {
            const allowed = filter.value as unknown[];
            data = data.filter((row) =>
              allowed.includes(row[filter.column as keyof SummaryRow])
            );
          }
          for (const sort of query.order) {
            const direction = sort.options.ascending === false ? -1 : 1;
            data = [...data].sort((a, b) => {
              const left = String(a[sort.column as keyof SummaryRow]);
              const right = String(b[sort.column as keyof SummaryRow]);
              return left < right ? -direction : left > right ? direction : 0;
            });
          }
          return Promise.resolve({ data, error: null }).then(resolve);
        },
      };
      return builder;
    },
  } as unknown as SupabaseClient;
  return { db, queries };
}

const PAGE_CONTACTS = ['contact-ana', 'contact-bia'];

describe('loadLatestSimulationTotals', () => {
  it('reads the page once and keeps each contact’s newest simulation total', async () => {
    const { db, queries } = fakeDb([
      {
        id: 'sim-old',
        account_id: 'account-1',
        contact_id: 'contact-ana',
        code: 'FD-OLD1',
        submitted_at: '2026-01-02T12:00:00.000Z',
        total_cents: 1_000_000,
      },
      {
        id: 'sim-new',
        account_id: 'account-1',
        contact_id: 'contact-ana',
        code: 'FD-NEW2',
        submitted_at: '2026-06-15T12:00:00.000Z',
        total_cents: 2_000_000,
      },
      {
        id: 'sim-bia',
        account_id: 'account-1',
        contact_id: 'contact-bia',
        code: 'FD-BIA3',
        submitted_at: '2026-03-01T12:00:00.000Z',
        total_cents: 50_000,
      },
      {
        id: 'sim-other-page',
        account_id: 'account-1',
        contact_id: 'contact-off-page',
        code: 'FD-OFF4',
        submitted_at: '2026-07-01T12:00:00.000Z',
        total_cents: 9_000_000,
      },
      {
        id: 'sim-other-account',
        account_id: 'account-2',
        contact_id: 'contact-ana',
        code: 'FD-ACC2',
        submitted_at: '2026-08-01T12:00:00.000Z',
        total_cents: 8_000_000,
      },
    ]);

    const totals = await loadLatestSimulationTotals(
      db,
      'account-1',
      PAGE_CONTACTS
    );

    expect(queries).toHaveLength(1);
    expect(queries[0]).toMatchObject({
      table: 'lead_simulation_summaries',
      select: 'id, account_id, contact_id, code, submitted_at, total_cents',
      eq: [{ column: 'account_id', value: 'account-1' }],
      in: [{ column: 'contact_id', value: PAGE_CONTACTS }],
      order: [{ column: 'submitted_at', options: { ascending: false } }],
    });
    expect(totals.get('contact-ana')).toEqual({
      code: 'FD-NEW2',
      totalCents: 2_000_000,
    });
    expect(totals.get('contact-bia')).toEqual({
      code: 'FD-BIA3',
      totalCents: 50_000,
    });
    expect(totals.has('contact-off-page')).toBe(false);
    expect(totals.has('contact-caio')).toBe(false);
  });

  it('does not query when the page has no contacts', async () => {
    const { db, queries } = fakeDb([]);

    const totals = await loadLatestSimulationTotals(db, 'account-1', []);

    expect(queries).toHaveLength(0);
    expect(totals.size).toBe(0);
  });

  it('returns no totals when the read fails, so the contact list still loads', async () => {
    const { db } = fakeDb([], { error: true });

    const totals = await loadLatestSimulationTotals(
      db,
      'account-1',
      PAGE_CONTACTS
    );

    expect(totals.size).toBe(0);
  });

  it('accepts total_cents as the bigint string the view can return', async () => {
    const { db } = fakeDb([
      {
        id: 'sim-new',
        account_id: 'account-1',
        contact_id: 'contact-ana',
        code: 'FD-NEW2',
        submitted_at: '2026-06-15T12:00:00.000Z',
        total_cents: '2000000' as unknown as number,
      },
    ]);

    const totals = await loadLatestSimulationTotals(
      db,
      'account-1',
      PAGE_CONTACTS
    );

    expect(totals.get('contact-ana')).toEqual({
      code: 'FD-NEW2',
      totalCents: 2_000_000,
    });
  });
});
