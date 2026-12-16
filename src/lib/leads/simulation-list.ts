import type { SupabaseClient } from '@supabase/supabase-js';

import { zonedDayStart } from '@/lib/ai/usage-days';

export const SIMULATION_PAGE_SIZE = 25;

export const SIMULATION_SORT_COLUMNS = [
  'code',
  'submitted_at',
  'contact_name',
  'company',
  'total_cents',
  'expense_count',
  'origin_label',
] as const;

export type SimulationSortColumn = (typeof SIMULATION_SORT_COLUMNS)[number];

/** Same alphabet as migration 073. `toLowerCase` covers uppercase accents. */
const FOLD_FROM = 'áàâãäéèêëíìîïóòôõöúùûüçñ';
const FOLD_TO = 'aaaaaeeeeiiiiooooouuuucn';

export function foldSearch(value: string): string {
  const lower = value.toLowerCase();
  let folded = '';
  for (const char of lower) {
    const index = FOLD_FROM.indexOf(char);
    folded += index === -1 ? char : FOLD_TO[index];
  }
  return folded;
}

function likeContains(raw: string): string | null {
  const folded = foldSearch(raw).trim();
  if (!folded) return null;
  const escaped = folded.replace(/[\\%_]/g, (char) => `\\${char}`);
  return `%${escaped}%`;
}

export interface SimulationListControls {
  search: string;
  origin: string;
  from: string;
  to: string;
  sort: SimulationSortColumn;
  ascending: boolean;
  page: number;
}

export const INITIAL_SIMULATION_LIST: SimulationListControls = {
  search: '',
  origin: '',
  from: '',
  to: '',
  sort: 'submitted_at',
  ascending: false,
  page: 0,
};

export type SimulationListAction =
  | { type: 'search'; value: string }
  | { type: 'origin'; value: string }
  | { type: 'period'; from: string; to: string }
  | { type: 'sort'; column: SimulationSortColumn }
  | { type: 'page'; page: number }
  | { type: 'clear' };

export function applySimulationListAction(
  state: SimulationListControls,
  action: SimulationListAction
): SimulationListControls {
  switch (action.type) {
    case 'search':
      return { ...state, search: action.value, page: 0 };
    case 'origin':
      return { ...state, origin: action.value, page: 0 };
    case 'period':
      return { ...state, from: action.from, to: action.to, page: 0 };
    case 'sort': {
      const ascending = state.sort === action.column ? !state.ascending : true;
      return { ...state, sort: action.column, ascending, page: 0 };
    }
    case 'page':
      return { ...state, page: action.page };
    case 'clear':
      return { ...state, search: '', origin: '', from: '', to: '', page: 0 };
  }
}

export interface AccountSimulationRow {
  id: string;
  contactId: string | null;
  code: string;
  submittedAt: string;
  contactName: string;
  company: string;
  totalCents: number;
  expenseCount: number;
  originLabel: string | null;
}

export interface AccountSimulationPage {
  rows: AccountSimulationRow[];
  totalCount: number;
  error: boolean;
}

export interface SimulationListQuery {
  accountId: string;
  search: string;
  origin: string;
  fromDay: string;
  toDay: string;
  sort: SimulationSortColumn;
  ascending: boolean;
  page: number;
  pageSize: number;
}

const SIMULATION_TIME_ZONE = 'America/Sao_Paulo';

function calendarDay(day: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const [year, month, date] = day.split('-').map(Number);
  const utc = new Date(Date.UTC(year, month - 1, date));
  if (
    utc.getUTCFullYear() !== year ||
    utc.getUTCMonth() !== month - 1 ||
    utc.getUTCDate() !== date
  ) {
    return null;
  }
  return day;
}

function nextCalendarDay(day: string): string {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, date + 1))
    .toISOString()
    .slice(0, 10);
}

function submittedFrom(day: string): string | null {
  const key = calendarDay(day);
  if (!key) return null;
  return zonedDayStart(key, SIMULATION_TIME_ZONE).toISOString();
}

function submittedUntil(day: string): string | null {
  const key = calendarDay(day);
  if (!key) return null;
  return zonedDayStart(
    nextCalendarDay(key),
    SIMULATION_TIME_ZONE
  ).toISOString();
}

function sortColumn(sort: string): SimulationSortColumn {
  return (SIMULATION_SORT_COLUMNS as readonly string[]).includes(sort)
    ? (sort as SimulationSortColumn)
    : 'submitted_at';
}

interface SummaryRow {
  id: string;
  contact_id: string | null;
  code: string;
  submitted_at: string;
  contact_name: string;
  company: string;
  total_cents: number | string;
  expense_count: number | string;
  origin_label: string | null;
}

export async function listAccountSimulations(
  db: SupabaseClient,
  query: SimulationListQuery
): Promise<AccountSimulationPage> {
  if (!query.accountId) return { rows: [], totalCount: 0, error: false };

  const sort = sortColumn(query.sort);
  const page = query.page < 0 ? 0 : query.page;
  const pageSize = query.pageSize > 0 ? query.pageSize : SIMULATION_PAGE_SIZE;
  const from = page * pageSize;
  const to = from + pageSize - 1;

  let request = db
    .from('lead_simulation_summaries')
    .select(
      'id, contact_id, code, submitted_at, contact_name, company, total_cents, expense_count, origin_label',
      { count: 'exact' }
    )
    .eq('account_id', query.accountId);

  const search = likeContains(query.search);
  if (search) request = request.like('search_text', search);
  const origin = likeContains(query.origin);
  if (origin) request = request.like('origin_search', origin);

  const periodFrom = submittedFrom(query.fromDay);
  if (periodFrom) request = request.gte('submitted_at', periodFrom);
  const periodUntil = submittedUntil(query.toDay);
  if (periodUntil) request = request.lt('submitted_at', periodUntil);

  const { data, count, error } = await request
    .order(sort, { ascending: query.ascending, nullsFirst: false })
    .order('submitted_at', { ascending: false })
    .order('id', { ascending: true })
    .range(from, to);

  if (error || !data) return { rows: [], totalCount: 0, error: true };

  const rows = (data as unknown as SummaryRow[]).map((row) => ({
    id: row.id,
    contactId: row.contact_id,
    code: row.code,
    submittedAt: row.submitted_at,
    contactName: row.contact_name,
    company: row.company,
    totalCents: Number(row.total_cents),
    expenseCount: Number(row.expense_count),
    originLabel: row.origin_label,
  }));

  return { rows, totalCount: count ?? rows.length, error: false };
}
