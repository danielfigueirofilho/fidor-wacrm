import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';

import {
  applySimulationListAction,
  foldSearch,
  INITIAL_SIMULATION_LIST,
  listAccountSimulations,
  SIMULATION_SORT_COLUMNS,
  type SimulationSortColumn,
} from './simulation-list';

type Row = Record<string, unknown>;

interface RecordedOrder {
  col: string;
  ascending: boolean;
  nullsFirst: boolean;
}

function likeMatch(value: unknown, pattern: string): boolean {
  if (typeof value !== 'string') return false;
  let regex = '';
  for (let index = 0; index < pattern.length; index += 1) {
    const char = pattern[index];
    if (char === '\\' && index + 1 < pattern.length) {
      regex += pattern[index + 1].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      index += 1;
      continue;
    }
    if (char === '%') regex += '[\\s\\S]*';
    else if (char === '_') regex += '[\\s\\S]';
    else regex += char.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${regex}$`).test(value);
}

function fakeSummaries(
  rows: Row[],
  options?: { error?: boolean }
): SupabaseClient {
  return {
    from(table: string) {
      if (table !== 'lead_simulation_summaries') {
        throw new Error(`unexpected table ${table}`);
      }
      const filters: {
        op: 'eq' | 'like' | 'gte' | 'lt';
        col: string;
        value: unknown;
      }[] = [];
      const orders: RecordedOrder[] = [];
      let rangeFrom = 0;
      let rangeTo = rows.length - 1;
      const builder = {
        select() {
          return builder;
        },
        eq(col: string, value: unknown) {
          filters.push({ op: 'eq', col, value });
          return builder;
        },
        like(col: string, value: unknown) {
          filters.push({ op: 'like', col, value });
          return builder;
        },
        gte(col: string, value: unknown) {
          filters.push({ op: 'gte', col, value });
          return builder;
        },
        lt(col: string, value: unknown) {
          filters.push({ op: 'lt', col, value });
          return builder;
        },
        order(
          col: string,
          opts?: { ascending?: boolean; nullsFirst?: boolean }
        ) {
          orders.push({
            col,
            ascending: opts?.ascending !== false,
            nullsFirst: opts?.nullsFirst === true,
          });
          return builder;
        },
        range(from: number, to: number) {
          rangeFrom = from;
          rangeTo = to;
          return builder;
        },
        then(
          resolve: (value: {
            data: Row[] | null;
            error: { message: string } | null;
            count: number | null;
          }) => unknown
        ) {
          if (options?.error) {
            return Promise.resolve({
              data: null,
              error: { message: 'read failed' },
              count: null,
            }).then(resolve);
          }
          let data = rows.filter((row) =>
            filters.every((filter) => {
              const cell = row[filter.col];
              if (filter.op === 'eq') return cell === filter.value;
              if (filter.op === 'like')
                return likeMatch(cell, String(filter.value));
              if (filter.op === 'gte')
                return String(cell) >= String(filter.value);
              return String(cell) < String(filter.value);
            })
          );
          data = [...data].sort((left, right) => {
            for (const order of orders) {
              const compared = compareCells(
                left[order.col],
                right[order.col],
                order
              );
              if (compared !== 0) return compared;
            }
            return 0;
          });
          const count = data.length;
          data = data.slice(rangeFrom, rangeTo + 1);
          return Promise.resolve({ data, error: null, count }).then(resolve);
        },
      };
      return builder;
    },
  } as unknown as SupabaseClient;
}

function compareCells(
  left: unknown,
  right: unknown,
  order: RecordedOrder
): number {
  const leftMissing = left == null;
  const rightMissing = right == null;
  if (leftMissing || rightMissing) {
    if (leftMissing && rightMissing) return 0;
    if (order.nullsFirst) return leftMissing ? -1 : 1;
    return leftMissing ? 1 : -1;
  }
  if (left < right!) return order.ascending ? -1 : 1;
  if (left > right!) return order.ascending ? 1 : -1;
  return 0;
}

const ACCOUNT = 'account-a';

function summary(overrides: Row): Row {
  return {
    id: 's1',
    account_id: ACCOUNT,
    contact_id: 'contact-1',
    code: 'FD-AAAA',
    submitted_at: '2026-06-15T15:30:00.000Z',
    contact_name: 'José da Silva',
    company: 'Ácme Ltda',
    total_cents: 2000000,
    expense_count: 2,
    origin_label: 'Verão · Google',
    search_text: 'fd-aaaa jose da silva acme ltda',
    origin_search: 'google verao',
    ...overrides,
  };
}

const rows = [
  summary({}),
  summary({
    id: 's2',
    code: 'FD-BBBB',
    submitted_at: '2026-03-01T10:00:00.000Z',
    contact_name: 'Ana Lima',
    company: 'Lima SA',
    contact_id: 'contact-2',
    total_cents: 5000,
    expense_count: 1,
    origin_label: 'blog.example',
    search_text: 'fd-bbbb ana lima lima sa',
    origin_search: 'https://blog.example/post',
  }),
  summary({
    id: 's3',
    code: 'FD-CCCC',
    submitted_at: '2026-08-01T08:00:00.000Z',
    contact_name: 'Bruno Costa',
    company: 'Beta',
    contact_id: 'contact-3',
    total_cents: 100,
    expense_count: 3,
    origin_label: 'zzz.example',
    search_text: 'fd-cccc bruno costa beta',
    origin_search: '',
  }),
  summary({
    id: 'other',
    account_id: 'account-b',
    code: 'FD-ZZZZ',
    contact_name: 'José da Silva',
    company: 'Ácme Ltda',
    search_text: 'fd-zzzz jose da silva acme ltda',
    total_cents: 999,
  }),
];

function query(
  overrides: Partial<Parameters<typeof listAccountSimulations>[1]> = {}
) {
  return listAccountSimulations(fakeSummaries(rows), {
    accountId: ACCOUNT,
    search: '',
    origin: '',
    fromDay: '',
    toDay: '',
    sort: 'submitted_at',
    ascending: false,
    page: 0,
    pageSize: 25,
    ...overrides,
  });
}

describe('foldSearch', () => {
  it('folds case and Portuguese accents', () => {
    expect(foldSearch('José')).toBe('jose');
    expect(foldSearch('ÁCME')).toBe('acme');
    expect(foldSearch('FD-Bbbb')).toBe('fd-bbbb');
  });
});

describe('listAccountSimulations', () => {
  it('lists the account newest first and hides another account', async () => {
    const page = await query();

    expect(page.error).toBe(false);
    expect(page.totalCount).toBe(3);
    expect(page.rows.map((row) => row.code)).toEqual([
      'FD-CCCC',
      'FD-AAAA',
      'FD-BBBB',
    ]);
    expect(page.rows[1]).toEqual({
      id: 's1',
      contactId: 'contact-1',
      code: 'FD-AAAA',
      submittedAt: '2026-06-15T15:30:00.000Z',
      contactName: 'José da Silva',
      company: 'Ácme Ltda',
      totalCents: 2000000,
      expenseCount: 2,
      originLabel: 'Verão · Google',
    });
    expect(page.rows.map((row) => row.code)).not.toContain('FD-ZZZZ');
  });

  it('keeps a simulation whose contact was deleted', async () => {
    const page = await listAccountSimulations(
      fakeSummaries([
        summary({
          id: 'orphan',
          code: 'FD-ABCD',
          contact_id: null,
          contact_name: 'Marina Dias',
          company: 'Dias SA',
          total_cents: 1200000,
          expense_count: 1,
          origin_label: null,
        }),
      ]),
      {
        accountId: ACCOUNT,
        search: '',
        origin: '',
        fromDay: '',
        toDay: '',
        sort: 'submitted_at',
        ascending: false,
        page: 0,
        pageSize: 25,
      }
    );

    expect(page.error).toBe(false);
    expect(page.totalCount).toBe(1);
    expect(page.rows[0]).toEqual({
      id: 'orphan',
      contactId: null,
      code: 'FD-ABCD',
      submittedAt: '2026-06-15T15:30:00.000Z',
      contactName: 'Marina Dias',
      company: 'Dias SA',
      totalCents: 1200000,
      expenseCount: 1,
      originLabel: null,
    });
  });

  it('matches code, contact and company with or without accents', async () => {
    expect(
      (await query({ search: 'Jose' })).rows.map((row) => row.code)
    ).toEqual(['FD-AAAA']);
    expect(
      (await query({ search: 'JOSÉ' })).rows.map((row) => row.code)
    ).toEqual(['FD-AAAA']);
    expect(
      (await query({ search: 'ácme' })).rows.map((row) => row.code)
    ).toEqual(['FD-AAAA']);
    expect(
      (await query({ search: 'fd-bbbb' })).rows.map((row) => row.code)
    ).toEqual(['FD-BBBB']);
    expect((await query({ search: '%' })).rows).toEqual([]);
  });

  it('combines period, origin, search and sort', async () => {
    const page = await query({
      search: 'lima',
      origin: 'BLOG',
      fromDay: '2026-03-01',
      toDay: '2026-03-31',
      sort: 'code',
      ascending: true,
    });

    expect(page.rows.map((row) => row.code)).toEqual(['FD-BBBB']);

    const outside = await query({
      search: 'lima',
      fromDay: '2026-06-01',
      toDay: '2026-06-30',
    });
    expect(outside.rows).toEqual([]);

    const campaign = await query({ origin: 'verao' });
    expect(campaign.rows.map((row) => row.code)).toEqual(['FD-AAAA']);
  });

  it('keeps 22:00 in São Paulo inside the calendar day the list shows', async () => {
    // 15/12 22:00 in America/Sao_Paulo is 16/12 01:00 UTC. A UTC day cut
    // drops that row from the filter 15/12–15/12.
    const evening = summary({
      id: 'evening',
      code: 'FD-HHHH',
      submitted_at: '2026-12-16T01:00:00.000Z',
      contact_name: 'Noite',
      company: 'Noite',
      search_text: 'fd-hhhh noite noite',
      origin_search: '',
    });
    const midnight = summary({
      id: 'next-midnight',
      code: 'FD-JJJJ',
      submitted_at: '2026-12-16T03:00:00.000Z',
      contact_name: 'Amanha',
      company: 'Amanha',
      search_text: 'fd-jjjj amanha amanha',
      origin_search: '',
    });
    const page = await listAccountSimulations(
      fakeSummaries([...rows, evening, midnight]),
      {
        accountId: ACCOUNT,
        search: '',
        origin: '',
        fromDay: '2026-12-15',
        toDay: '2026-12-15',
        sort: 'submitted_at',
        ascending: false,
        page: 0,
        pageSize: 25,
      }
    );

    expect(page.rows.map((row) => row.code)).toEqual(['FD-HHHH']);
  });

  it('sorts every column both ways and keeps that order on the next page', async () => {
    // Order the stand-in database returns: UTF-16 code points, so "Verão"
    // and "Ácme" sort after the ASCII letters that have a smaller code point.
    const expected: Record<SimulationSortColumn, [string, string, string]> = {
      code: ['FD-AAAA', 'FD-BBBB', 'FD-CCCC'],
      submitted_at: ['FD-BBBB', 'FD-AAAA', 'FD-CCCC'],
      contact_name: ['Ana Lima', 'Bruno Costa', 'José da Silva'],
      company: ['Beta', 'Lima SA', 'Ácme Ltda'],
      total_cents: ['FD-CCCC', 'FD-BBBB', 'FD-AAAA'],
      expense_count: ['FD-BBBB', 'FD-AAAA', 'FD-CCCC'],
      origin_label: ['Verão · Google', 'blog.example', 'zzz.example'],
    };

    for (const column of SIMULATION_SORT_COLUMNS) {
      const ascending = await query({
        sort: column,
        ascending: true,
        pageSize: 1,
        page: 1,
      });
      const label =
        column === 'contact_name'
          ? ascending.rows[0]?.contactName
          : column === 'company'
            ? ascending.rows[0]?.company
            : column === 'origin_label'
              ? (ascending.rows[0]?.originLabel ?? ascending.rows[0]?.code)
              : ascending.rows[0]?.code;
      expect(label, `${column} ascending page 2`).toBe(expected[column][1]);

      const descending = await query({
        sort: column,
        ascending: false,
        pageSize: 1,
        page: 0,
      });
      const first =
        column === 'contact_name'
          ? descending.rows[0]?.contactName
          : column === 'company'
            ? descending.rows[0]?.company
            : column === 'origin_label'
              ? (descending.rows[0]?.originLabel ?? descending.rows[0]?.code)
              : descending.rows[0]?.code;
      expect(first, `${column} descending first page`).toBe(
        expected[column][2]
      );
      expect(descending.totalCount).toBe(3);
    }
  });

  it('reports a failed read without rows', async () => {
    const page = await listAccountSimulations(
      fakeSummaries(rows, { error: true }),
      {
        accountId: ACCOUNT,
        search: '',
        origin: '',
        fromDay: '',
        toDay: '',
        sort: 'submitted_at',
        ascending: false,
        page: 0,
        pageSize: 25,
      }
    );
    expect(page).toEqual({ rows: [], totalCount: 0, error: true });
  });
});

describe('applySimulationListAction', () => {
  it('keeps the sort when the page changes and resets the page when the query changes', () => {
    const sorted = applySimulationListAction(INITIAL_SIMULATION_LIST, {
      type: 'sort',
      column: 'total_cents',
    });
    expect(sorted).toMatchObject({
      sort: 'total_cents',
      ascending: true,
      page: 0,
    });

    const flipped = applySimulationListAction(sorted, {
      type: 'sort',
      column: 'total_cents',
    });
    expect(flipped.ascending).toBe(false);

    const next = applySimulationListAction(flipped, { type: 'page', page: 2 });
    expect(next).toMatchObject({
      sort: 'total_cents',
      ascending: false,
      page: 2,
    });

    const searched = applySimulationListAction(next, {
      type: 'search',
      value: 'jose',
    });
    expect(searched).toMatchObject({
      search: 'jose',
      sort: 'total_cents',
      ascending: false,
      page: 0,
    });

    const filtered = applySimulationListAction(searched, {
      type: 'period',
      from: '2026-06-01',
      to: '2026-06-30',
    });
    expect(filtered.page).toBe(0);
    expect(filtered.sort).toBe('total_cents');

    const origin = applySimulationListAction(filtered, {
      type: 'origin',
      value: 'verao',
    });
    expect(origin.origin).toBe('verao');
    expect(origin.sort).toBe('total_cents');

    const cleared = applySimulationListAction(origin, { type: 'clear' });
    expect(cleared).toMatchObject({
      search: '',
      origin: '',
      from: '',
      to: '',
      sort: 'total_cents',
      ascending: false,
      page: 0,
    });
  });
});
