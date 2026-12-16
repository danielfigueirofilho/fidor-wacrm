import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const sql = readFileSync(
  join(
    process.cwd(),
    'supabase',
    'migrations',
    '075_store_lead_simulation.sql'
  ),
  'utf8'
);

describe('075 store lead simulation', () => {
  it('opens the card and stores the simulation in one function', () => {
    const body = sql.slice(sql.indexOf('AS $$'), sql.indexOf('ALTER FUNCTION'));
    expect(body).toContain('public.open_lead_deal(');
    expect(body).toContain('public.insert_lead_simulation(');
    expect(body).not.toContain('COMMIT');
    expect(body).not.toContain('EXCEPTION');
    expect(sql).not.toContain(
      'CREATE OR REPLACE FUNCTION public.open_lead_deal'
    );
    expect(sql).not.toContain(
      'CREATE OR REPLACE FUNCTION public.insert_lead_simulation'
    );
    expect(sql).toContain(
      'REVOKE ALL ON FUNCTION public.store_lead_simulation'
    );
    expect(sql).toContain('FROM PUBLIC, anon, authenticated');
    expect(sql).toContain(
      'GRANT EXECUTE ON FUNCTION public.store_lead_simulation'
    );
    expect(sql).toContain('TO service_role');
  });
});
