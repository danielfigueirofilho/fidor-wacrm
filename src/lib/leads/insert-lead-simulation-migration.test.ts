import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const sql = readFileSync(
  join(
    process.cwd(),
    'supabase',
    'migrations',
    '072_insert_lead_simulation.sql'
  ),
  'utf8'
);

describe('072 insert lead simulation', () => {
  it('writes the simulation and its expenses in one function', () => {
    const body = sql.slice(sql.indexOf('AS $$'), sql.indexOf('ALTER FUNCTION'));
    expect(body).toContain('INSERT INTO lead_simulations');
    expect(body).toContain('INSERT INTO lead_simulation_expenses');
    expect(body).not.toContain('COMMIT');
    expect(sql).toContain(
      'GRANT EXECUTE ON FUNCTION public.insert_lead_simulation'
    );
    expect(sql).toContain('TO service_role');
  });
});
