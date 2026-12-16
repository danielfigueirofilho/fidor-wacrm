// Simulation vocabulary, matching the landing schema
// (fidor-lps/src/lib/simulation-schema.ts and fidor-lps/src/content.ts).
// The CRM does not calculate anything: it checks the shape and stores
// what the lead typed.

export const EXPENSE_CATEGORIES = [
  'Plano de saúde',
  'Plano odontológico',
  'Seguro de vida',
  'Vale-refeição (VR)',
  'Vale-alimentação (VA)',
  'Vale-transporte (VT)',
  'Patrimonial',
  'Frota',
  'Responsabilidade civil',
  'Cyber',
  'Garantia',
  'Cargas',
  'Outros seguros ou benefícios',
] as const;

export const RENEWAL_OPTIONS = [
  'Em até 1 mês',
  'De 1 a 3 meses',
  'De 3 a 6 meses',
  'De 6 meses a 1 ano',
  'Mais de 1 ano',
  'Não sei',
] as const;

export const INSTALLMENT_PERIODICITY = 'Parcelado';

export const PERIODICITY_OPTIONS = [
  'Mensal',
  'Anual',
  INSTALLMENT_PERIODICITY,
] as const;

const INSTALLMENT_MIN = 2;
const INSTALLMENT_MAX = 12;

/** Area code + number, as the landing sends it: 10 digits (landline) or 11 (mobile). */
export function toBrazilE164(phone: string): string | null {
  if (!/^\d{10,11}$/.test(phone)) return null;
  return `+55${phone}`;
}

export class SimulationPayloadError extends Error {
  readonly fields: string[];

  constructor(fields: string[]) {
    super('Invalid simulation payload');
    this.name = 'SimulationPayloadError';
    this.fields = fields;
  }
}

export interface ParsedExpense {
  category: string;
  supplier: string;
  renewal: string;
  periodicity: string;
  valueCents: number;
  installments: number | null;
}

export interface ParsedSimulation {
  expenses: ParsedExpense[];
  name: string;
  company: string;
  email: string;
  /** National digits, as the lead typed them. */
  phone: string;
  phoneE164: string;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  utmTerm: string | null;
  utmContent: string | null;
  referrer: string | null;
  landingPath: string | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requiredText(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function optionalText(
  value: unknown,
  field: string,
  fields: string[]
): string | null {
  if (value == null) return null;
  if (typeof value !== 'string') {
    fields.push(field);
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function oneOf(value: unknown, allowed: readonly string[]): value is string {
  return typeof value === 'string' && allowed.includes(value);
}

function isCents(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1;
}

function isInstallmentCount(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= INSTALLMENT_MIN &&
    value <= INSTALLMENT_MAX
  );
}

function parseExpense(
  value: unknown,
  index: number,
  fields: string[]
): ParsedExpense | null {
  const path = `expenses.${index}`;
  if (!isRecord(value)) {
    fields.push(path);
    return null;
  }

  if (!oneOf(value.type, EXPENSE_CATEGORIES)) fields.push(`${path}.type`);
  if (!oneOf(value.renewal, RENEWAL_OPTIONS)) fields.push(`${path}.renewal`);
  if (!oneOf(value.periodicity, PERIODICITY_OPTIONS))
    fields.push(`${path}.periodicity`);
  if (!isCents(value.valueCents)) fields.push(`${path}.valueCents`);

  const supplier = requiredText(value.supplier);
  if (!supplier) fields.push(`${path}.supplier`);

  const isInstallment = value.periodicity === INSTALLMENT_PERIODICITY;
  const installmentsAbsent = value.installments == null;
  let installments: number | null = null;
  if (isInstallment) {
    if (!isInstallmentCount(value.installments))
      fields.push(`${path}.installments`);
    else installments = value.installments;
  } else if (!installmentsAbsent && !isInstallmentCount(value.installments)) {
    fields.push(`${path}.installments`);
  }

  if (!oneOf(value.type, EXPENSE_CATEGORIES) || !supplier) return null;
  if (!oneOf(value.renewal, RENEWAL_OPTIONS)) return null;
  if (!oneOf(value.periodicity, PERIODICITY_OPTIONS)) return null;
  if (!isCents(value.valueCents)) return null;
  if (isInstallment && installments == null) return null;

  return {
    category: value.type,
    supplier,
    renewal: value.renewal,
    periodicity: value.periodicity,
    valueCents: value.valueCents,
    installments,
  };
}

function parseUtm(value: unknown, fields: string[]) {
  const empty = {
    utmSource: null,
    utmMedium: null,
    utmCampaign: null,
    utmTerm: null,
    utmContent: null,
  };
  if (value == null) return empty;
  if (!isRecord(value)) {
    fields.push('utm');
    return empty;
  }
  return {
    utmSource: optionalText(value.source, 'utm.source', fields),
    utmMedium: optionalText(value.medium, 'utm.medium', fields),
    utmCampaign: optionalText(value.campaign, 'utm.campaign', fields),
    utmTerm: optionalText(value.term, 'utm.term', fields),
    utmContent: optionalText(value.content, 'utm.content', fields),
  };
}

export function parseSimulationPayload(body: unknown): ParsedSimulation {
  if (!isRecord(body)) throw new SimulationPayloadError(['body']);

  const fields: string[] = [];
  const expenses: ParsedExpense[] = [];
  if (!Array.isArray(body.expenses) || body.expenses.length === 0) {
    fields.push('expenses');
  } else {
    body.expenses.forEach((expense, index) => {
      const parsed = parseExpense(expense, index, fields);
      if (parsed) expenses.push(parsed);
    });
  }

  const name = requiredText(body.name);
  if (!name) fields.push('name');
  const company = requiredText(body.company);
  if (!company) fields.push('company');

  const email = typeof body.email === 'string' ? body.email.trim() : '';
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  if (!emailOk) fields.push('email');

  const phone = typeof body.phone === 'string' ? body.phone : '';
  const phoneE164 = toBrazilE164(phone);
  if (!phoneE164) fields.push('phone');

  const utm = parseUtm(body.utm, fields);
  const referrer = optionalText(body.referrer, 'referrer', fields);
  const landingPath = optionalText(body.landingPath, 'landingPath', fields);

  if (fields.length > 0 || !name || !company || !phoneE164) {
    throw new SimulationPayloadError(fields);
  }

  return {
    expenses,
    name,
    company,
    email,
    phone,
    phoneE164,
    ...utm,
    referrer,
    landingPath,
  };
}
