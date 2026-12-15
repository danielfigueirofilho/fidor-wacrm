import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const sql = readFileSync(
  join(process.cwd(), 'supabase', 'migrations', '071_lead_funnel_race.sql'),
  'utf8'
);

describe('071 lead funnel race migration', () => {
  it('locks the lead funnel per account and keeps a single settings row', () => {
    expect(sql).toContain("hashtext('fidor.lead-funnel')");
    expect(sql).toContain('pg_advisory_xact_lock');
    expect(sql).toMatch(
      /INSERT INTO lead_settings \(account_id, pipeline_id\)[\s\S]*ON CONFLICT \(account_id\) DO NOTHING/
    );
    expect(sql).not.toMatch(/CREATE UNIQUE INDEX/i);
    expect(sql).not.toMatch(/ALTER TABLE deals/i);
    expect(sql).not.toMatch(/ALTER TABLE pipelines/i);
  });

  it('locks find-or-create of the lead deal on account and contact', () => {
    expect(sql).toContain("hashtext('fidor.lead-deal')");
    expect(sql).toContain(
      "hashtext(p_account_id::text || ':' || p_contact_id::text)"
    );
    expect(sql).toMatch(/status = 'open'/);
    expect(sql).toMatch(/ORDER BY created_at DESC/);
  });

  it('lets only the service role execute the lead functions', () => {
    expect(sql).toContain(
      'REVOKE ALL ON FUNCTION public.ensure_lead_funnel(UUID, UUID, TEXT, JSONB) FROM PUBLIC, anon, authenticated'
    );
    expect(sql).toContain(
      'GRANT EXECUTE ON FUNCTION public.ensure_lead_funnel(UUID, UUID, TEXT, JSONB) TO service_role'
    );
    expect(sql).toContain(
      'REVOKE ALL ON FUNCTION public.open_lead_deal(UUID, UUID, UUID, UUID, UUID, TEXT) FROM PUBLIC, anon, authenticated'
    );
    expect(sql).toContain(
      'GRANT EXECUTE ON FUNCTION public.open_lead_deal(UUID, UUID, UUID, UUID, UUID, TEXT) TO service_role'
    );
  });
});
