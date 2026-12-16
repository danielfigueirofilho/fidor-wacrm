import type { SupabaseClient } from '@supabase/supabase-js';

import { INTL_LOCALE_BY_APP } from '@/i18n/date-locale';
import { simulationCodePattern } from '@/lib/leads/simulation-code';

export interface ContactSimulationExpense {
  position: number;
  category: string;
  supplier: string;
  valueCents: number;
  periodicity: string;
  installments: number | null;
  renewal: string;
}

export interface ContactSimulationOrigin {
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  utmTerm: string | null;
  utmContent: string | null;
  referrer: string | null;
  landingPath: string | null;
}

/** Landing expenses are reais. The account currency does not apply. */
const SIMULATION_CURRENCY = 'BRL';

/** Format `value_cents` from the landing. Always reais, with cents. */
export function formatExpenseValue(valueCents: number, locale: string): string {
  const amount = valueCents / 100;
  const formatLocale = INTL_LOCALE_BY_APP[locale] ?? locale;
  const digits = { minimumFractionDigits: 2, maximumFractionDigits: 2 };
  try {
    return new Intl.NumberFormat(formatLocale, {
      style: 'currency',
      currency: SIMULATION_CURRENCY,
      ...digits,
    }).format(amount);
  } catch {
    return `${SIMULATION_CURRENCY} ${new Intl.NumberFormat(formatLocale, digits).format(amount)}`;
  }
}

/** One landing simulation as the contact panel shows it. */
export interface ContactSimulation {
  id: string;
  code: string;
  submittedAt: string;
  contactName: string;
  company: string;
  email: string;
  phone: string;
  origin: ContactSimulationOrigin;
  expenses: ContactSimulationExpense[];
  /** Set in the inbox when the code was typed in this conversation but the simulation belongs to a different contact. */
  belongsToAnotherContact?: boolean;
  /** Set when the simulation's contact row was deleted and contact_id is null. */
  contactDeleted?: boolean;
}

interface SimulationRow {
  id: string;
  code: string;
  submitted_at: string;
  contact_name: string;
  company: string;
  email: string;
  phone: string;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  utm_term: string | null;
  utm_content: string | null;
  referrer: string | null;
  landing_path: string | null;
}

interface ExpenseRow {
  simulation_id: string;
  position: number;
  category: string;
  supplier: string;
  renewal: string;
  periodicity: string;
  value_cents: number;
  installments: number | null;
}

interface SimulationRowWithContact extends SimulationRow {
  contact_id: string | null;
}

const SIMULATION_COLUMNS =
  'id, code, submitted_at, contact_name, company, email, phone, utm_source, utm_medium, utm_campaign, utm_term, utm_content, referrer, landing_path';

/** `FD-` plus 4 unambiguous characters, as stored on the simulation. */
export async function loadContactSimulations(
  db: SupabaseClient,
  contactId: string
): Promise<ContactSimulation[]> {
  const { data: simulations, error } = await db
    .from('lead_simulations')
    .select(SIMULATION_COLUMNS)
    .eq('contact_id', contactId);
  if (error || !simulations) return [];

  const rows = simulations as unknown as SimulationRow[];
  if (rows.length === 0) return [];
  return (await withExpenses(db, rows)) ?? [];
}

/**
 * Simulations for the open inbox conversation: the contact's own,
 * plus any simulation in the same account whose code appears in the
 * messages. A code that exists only on another account is ignored.
 */
export async function loadConversationSimulations(
  db: SupabaseClient,
  input: {
    accountId: string;
    contactId: string;
    messageTexts: readonly string[];
  }
): Promise<ContactSimulation[]> {
  const { data: own, error: ownError } = await db
    .from('lead_simulations')
    .select(`${SIMULATION_COLUMNS}, contact_id`)
    .eq('account_id', input.accountId)
    .eq('contact_id', input.contactId);
  if (ownError || !own) return [];

  const codes = codesInMessages(input.messageTexts);
  let mentioned: SimulationRowWithContact[] = [];
  if (codes.length > 0) {
    const { data, error } = await db
      .from('lead_simulations')
      .select(`${SIMULATION_COLUMNS}, contact_id`)
      .eq('account_id', input.accountId)
      .in('code', codes);
    if (error || !data) return [];
    mentioned = data as unknown as SimulationRowWithContact[];
  }

  const byId = new Map<string, SimulationRowWithContact>();
  for (const row of own as unknown as SimulationRowWithContact[]) {
    byId.set(row.id, row);
  }
  for (const row of mentioned) {
    if (!byId.has(row.id)) byId.set(row.id, row);
  }
  const rows = [...byId.values()];
  if (rows.length === 0) return [];

  const simulations = await withExpenses(db, rows);
  if (!simulations) return [];
  const contactById = new Map(rows.map((row) => [row.id, row.contact_id]));
  return simulations.map((simulation) => {
    const ownerId = contactById.get(simulation.id) ?? null;
    const contactDeleted = ownerId === null;
    return {
      ...simulation,
      contactDeleted,
      belongsToAnotherContact: !contactDeleted && ownerId !== input.contactId,
    };
  });
}

/** One simulation in this account, or null when the code is missing or belongs elsewhere. */
export async function loadSimulationByCode(
  db: SupabaseClient,
  accountId: string,
  code: string
): Promise<{ simulation: ContactSimulation; contactId: string | null } | null> {
  const normalized = code.trim().toUpperCase();
  const { data, error } = await db
    .from('lead_simulations')
    .select(`${SIMULATION_COLUMNS}, contact_id`)
    .eq('account_id', accountId)
    .eq('code', normalized);
  if (error || !data) return null;
  const row = (data as unknown as SimulationRowWithContact[])[0];
  if (!row) return null;
  const simulations = await withExpenses(db, [row]);
  const simulation = simulations?.[0];
  if (!simulation) return null;
  return { simulation, contactId: row.contact_id };
}

/** Contact that owns this code in the given account, or null. */
export async function findSimulationContactId(
  db: SupabaseClient,
  accountId: string,
  code: string
): Promise<string | null> {
  const normalized = code.trim().toUpperCase();
  const { data, error } = await db
    .from('lead_simulations')
    .select('contact_id')
    .eq('account_id', accountId)
    .eq('code', normalized);
  if (error || !data) return null;
  const rows = data as unknown as { contact_id: string | null }[];
  return rows[0]?.contact_id ?? null;
}

/** Message texts in one conversation that can contain a simulation code. */
export async function messageTextsContainingCodes(
  db: SupabaseClient,
  conversationId: string
): Promise<string[]> {
  const { data, error } = await db
    .from('messages')
    .select('content_text')
    .eq('conversation_id', conversationId)
    .ilike('content_text', '%FD-%')
    .order('created_at', { ascending: true });
  if (error || !data) return [];
  return (data as unknown as { content_text: string | null }[])
    .map((row) => row.content_text)
    .filter((text): text is string => Boolean(text));
}

function codesInMessages(messageTexts: readonly string[]): string[] {
  const pattern = simulationCodePattern('gi');
  const found = new Set<string>();
  for (const text of messageTexts) {
    for (const match of text.matchAll(pattern)) {
      found.add(match[0].toUpperCase());
    }
  }
  return [...found];
}

async function withExpenses(
  db: SupabaseClient,
  rows: SimulationRow[]
): Promise<ContactSimulation[] | null> {
  const { data: expenses, error: expenseError } = await db
    .from('lead_simulation_expenses')
    .select(
      'simulation_id, position, category, supplier, renewal, periodicity, value_cents, installments'
    )
    .in(
      'simulation_id',
      rows.map((row) => row.id)
    );
  if (expenseError || !expenses) return null;

  const bySimulation = new Map<string, ContactSimulationExpense[]>();
  for (const expense of expenses as unknown as ExpenseRow[]) {
    const list = bySimulation.get(expense.simulation_id) ?? [];
    list.push({
      position: expense.position,
      category: expense.category,
      supplier: expense.supplier,
      renewal: expense.renewal,
      periodicity: expense.periodicity,
      valueCents: expense.value_cents,
      installments: expense.installments,
    });
    bySimulation.set(expense.simulation_id, list);
  }
  for (const list of bySimulation.values()) {
    list.sort((a, b) => a.position - b.position);
  }

  return rows
    .map((row) => ({
      id: row.id,
      code: row.code,
      submittedAt: row.submitted_at,
      contactName: row.contact_name,
      company: row.company,
      email: row.email,
      phone: row.phone,
      origin: {
        utmSource: row.utm_source,
        utmMedium: row.utm_medium,
        utmCampaign: row.utm_campaign,
        utmTerm: row.utm_term,
        utmContent: row.utm_content,
        referrer: row.referrer,
        landingPath: row.landing_path,
      },
      expenses: bySimulation.get(row.id) ?? [],
    }))
    .sort((a, b) => Date.parse(b.submittedAt) - Date.parse(a.submittedAt));
}
