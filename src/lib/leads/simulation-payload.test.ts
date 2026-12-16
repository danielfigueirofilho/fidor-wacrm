import { describe, expect, it } from 'vitest';
import {
  EXPENSE_CATEGORIES,
  PERIODICITY_OPTIONS,
  RENEWAL_OPTIONS,
  toBrazilE164,
} from './simulation-payload';

// Copied from fidor-lps/src/content.ts. If the landing changes an option,
// this test fails until the CRM follows.
const LANDING_CATEGORIES = [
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
];

const LANDING_RENEWALS = [
  'Em até 1 mês',
  'De 1 a 3 meses',
  'De 3 a 6 meses',
  'De 6 meses a 1 ano',
  'Mais de 1 ano',
  'Não sei',
];

const LANDING_PERIODICITIES = ['Mensal', 'Anual', 'Parcelado'];

describe('simulation payload vocabulary', () => {
  it('matches the landing simulation schema', () => {
    expect([...EXPENSE_CATEGORIES]).toEqual(LANDING_CATEGORIES);
    expect([...RENEWAL_OPTIONS]).toEqual(LANDING_RENEWALS);
    expect([...PERIODICITY_OPTIONS]).toEqual(LANDING_PERIODICITIES);
  });
});

describe('toBrazilE164', () => {
  it('prefixes a national DDD number with +55', () => {
    expect(toBrazilE164('11987654321')).toBe('+5511987654321');
    expect(toBrazilE164('1133334444')).toBe('+551133334444');
  });

  it('rejects anything other than 10 or 11 digits', () => {
    expect(toBrazilE164('119876543')).toBeNull();
    expect(toBrazilE164('5511987654321')).toBeNull();
    expect(toBrazilE164('11 98765-4321')).toBeNull();
    expect(toBrazilE164('')).toBeNull();
  });
});
