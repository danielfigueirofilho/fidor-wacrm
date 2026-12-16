import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const sql = readFileSync(
  join(
    process.cwd(),
    'supabase',
    'migrations',
    '073_lead_simulation_summaries.sql'
  ),
  'utf8'
);

describe('073 lead simulation summaries', () => {
  it('adds a security invoker view and does not touch original wacrm tables', () => {
    expect(sql.toLowerCase()).toContain(
      'create or replace view public.lead_simulation_summaries'
    );
    expect(sql.toLowerCase()).toContain('security_invoker = true');
    expect(sql.toLowerCase()).not.toContain('security definer');
    expect(sql.toLowerCase()).not.toContain('create table');

    for (const table of [
      'contacts',
      'messages',
      'deals',
      'conversations',
      'profiles',
      'accounts',
      'pipelines',
    ]) {
      expect(sql.toLowerCase()).not.toContain(`alter table ${table}`);
      expect(sql.toLowerCase()).not.toContain(`alter table public.${table}`);
    }
  });

  it('sums typed value_cents and counts expenses without converting periodicity', () => {
    expect(sql.toLowerCase()).toContain('from lead_simulations');
    expect(sql.toLowerCase()).toContain('lead_simulation_expenses');
    expect(sql.toLowerCase()).toMatch(/coalesce\(\s*sum\(e\.value_cents\)/);
    expect(sql.toLowerCase()).toContain('count(e.id)');
    expect(sql.toLowerCase()).not.toMatch(/value_cents\s*\*/);
    expect(sql.toLowerCase()).not.toContain('installments');
    expect(sql.toLowerCase()).toContain('as total_cents');
    expect(sql.toLowerCase()).toContain('as expense_count');
  });

  it('folds accents for code, contact and company search, and keeps an origin column', () => {
    // Uppercase accents are mapped before lower(), so a C-locale database
    // still folds "Ácme" the same way the page folds a typed search.
    expect(sql).toContain('ÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ');
    expect(sql).toContain('AAAAAEEEEIIIIOOOOOUUUUCN');
    expect(sql).toContain('áàâãäéèêëíìîïóòôõöúùûüçñ');
    expect(sql).toContain('aaaaaeeeeiiiiooooouuuucn');
    expect(sql.toLowerCase()).toContain('as search_text');
    expect(sql.toLowerCase()).toContain('as origin_search');
    expect(sql.toLowerCase()).toContain('as origin_label');
    expect(sql).toContain(' · ');
  });

  it('lets account members read the view and does not grant anonymous access', () => {
    expect(sql.toLowerCase()).toContain(
      'grant select on public.lead_simulation_summaries to authenticated, service_role'
    );
    expect(sql.toLowerCase()).toContain(
      'revoke all on public.lead_simulation_summaries from public, anon'
    );
  });
});
