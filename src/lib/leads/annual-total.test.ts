import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { expenseAnnualCents, simulationAnnualCents } from './annual-total';
import { appendSimulationNote } from './simulation-note';

const sql = readFileSync(
  join(process.cwd(), 'supabase', 'migrations', '074_lead_annual_total.sql'),
  'utf8'
);

// Worked example, also executed in supabase/ci/lead-annual-deal-check.sql:
// Mensal R$ 1.000 × 12, Anual R$ 1.000 × 1, Parcelado R$ 250 × 4.
const WORKED = [
  {
    periodicity: 'Mensal',
    valueCents: 100_000,
    installments: null,
    annualCents: 1_200_000,
  },
  {
    periodicity: 'Anual',
    valueCents: 100_000,
    installments: null,
    annualCents: 100_000,
  },
  {
    periodicity: 'Parcelado',
    valueCents: 25_000,
    installments: 4,
    annualCents: 100_000,
  },
] as const;

describe('annual total', () => {
  it('annualizes Mensal, Anual and Parcelado, then sums the simulation', () => {
    for (const expense of WORKED) {
      expect(expenseAnnualCents(expense)).toBe(expense.annualCents);
    }
    expect(simulationAnnualCents(WORKED)).toBe(1_400_000);
    expect(
      expenseAnnualCents({
        periodicity: 'Outra',
        valueCents: 80,
        installments: null,
      })
    ).toBe(80);
    expect(
      expenseAnnualCents({
        periodicity: 'Parcelado',
        valueCents: 80,
        installments: null,
      })
    ).toBe(0);
  });

  it('matches lead_expense_annual_cents, which the view and the card both call', () => {
    const fn = sql.slice(
      sql.toLowerCase().indexOf('function public.lead_expense_annual_cents'),
      sql.toLowerCase().indexOf('create or replace view')
    );
    expect(fn).toContain("WHEN 'Mensal' THEN");
    expect(fn).toContain('::bigint * 12');
    expect(fn).toContain("WHEN 'Anual' THEN");
    expect(fn).toContain("WHEN 'Parcelado' THEN");
    expect(fn).toContain('COALESCE(p_installments, 0)');

    const rest = sql.slice(sql.toLowerCase().indexOf('create or replace view'));
    expect(rest.toLowerCase()).not.toMatch(/value_cents\s*\*\s*12/);
    const calls = rest.match(/lead_expense_annual_cents\(/gi) ?? [];
    expect(calls.length).toBeGreaterThanOrEqual(2);
  });

  it('appends the new code under the team notes and does not erase them', () => {
    expect(appendSimulationNote(null, 'FD-AAAA')).toBe('Simulação FD-AAAA');
    expect(appendSimulationNote('   ', 'FD-AAAA')).toBe('Simulação FD-AAAA');
    expect(appendSimulationNote('Ligar amanhã', 'FD-AAAA')).toBe(
      'Ligar amanhã\nSimulação FD-AAAA'
    );
    expect(
      appendSimulationNote('Ligar amanhã\nSimulação FD-AAAA', 'FD-BBBB')
    ).toBe('Ligar amanhã\nSimulação FD-AAAA\nSimulação FD-BBBB');
    expect(sql).toContain("'Simulação ' || p_code");
  });
});
