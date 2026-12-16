import type { SupabaseClient } from '@supabase/supabase-js';

/** Columns ticket 16 reads from `lead_simulation_summaries` (migration 073). */
const SUMMARY_COLUMNS =
  'id, account_id, contact_id, code, submitted_at, total_cents';

export interface ContactListSimulation {
  code: string;
  totalCents: number;
}

interface SummaryRow {
  contact_id: string;
  code: string;
  submitted_at: string;
  total_cents: number | string;
}

/**
 * Latest simulation per contact for the contacts on this page.
 * One read of `lead_simulation_summaries`. The view's `total_cents`
 * is the sum of `value_cents` for that simulation, with no
 * periodicity conversion. A contact with no row is absent.
 */
export async function loadLatestSimulationTotals(
  db: SupabaseClient,
  accountId: string,
  contactIds: readonly string[]
): Promise<Map<string, ContactListSimulation>> {
  const latest = new Map<string, ContactListSimulation>();
  if (contactIds.length === 0) return latest;

  const { data, error } = await db
    .from('lead_simulation_summaries')
    .select(SUMMARY_COLUMNS)
    .eq('account_id', accountId)
    .in('contact_id', contactIds)
    .order('submitted_at', { ascending: false });
  if (error || !data) return latest;

  for (const row of data as unknown as SummaryRow[]) {
    if (latest.has(row.contact_id)) continue;
    const totalCents = Number(row.total_cents);
    if (!Number.isFinite(totalCents)) continue;
    latest.set(row.contact_id, { code: row.code, totalCents });
  }
  return latest;
}
