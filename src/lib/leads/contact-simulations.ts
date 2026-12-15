import type { SupabaseClient } from '@supabase/supabase-js';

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

const EXPENSE_FORMAT_LOCALES: Record<string, string> = {
  pt: 'pt-BR',
  en: 'en-US',
  es: 'es',
  ko: 'ko-KR',
};

/** Landing expenses are reais. The account currency does not apply. */
export const SIMULATION_CURRENCY = 'BRL';

/** Format `value_cents` from the landing. Always reais, with cents. */
export function formatExpenseValue(valueCents: number, locale: string): string {
  const amount = valueCents / 100;
  const formatLocale = EXPENSE_FORMAT_LOCALES[locale] ?? locale;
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

export async function loadContactSimulations(
  db: SupabaseClient,
  contactId: string
): Promise<ContactSimulation[]> {
  const { data: simulations, error } = await db
    .from('lead_simulations')
    .select(
      'id, code, submitted_at, contact_name, company, email, phone, utm_source, utm_medium, utm_campaign, utm_term, utm_content, referrer, landing_path'
    )
    .eq('contact_id', contactId);
  if (error || !simulations) return [];

  const rows = simulations as unknown as SimulationRow[];
  if (rows.length === 0) return [];

  const { data: expenses, error: expenseError } = await db
    .from('lead_simulation_expenses')
    .select(
      'simulation_id, position, category, supplier, renewal, periodicity, value_cents, installments'
    )
    .in(
      'simulation_id',
      rows.map((row) => row.id)
    );
  if (expenseError || !expenses) return [];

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
