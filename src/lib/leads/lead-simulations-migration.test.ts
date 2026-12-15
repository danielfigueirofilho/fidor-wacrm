import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  EXPENSE_CATEGORIES,
  PERIODICITY_OPTIONS,
  RENEWAL_OPTIONS,
} from './simulation-payload';

const sql = readFileSync(
  join(process.cwd(), 'supabase', 'migrations', '070_lead_simulations.sql'),
  'utf8'
);

function policy(name: string): string {
  const marker = `CREATE POLICY ${name}`;
  const start = sql.indexOf(marker);
  expect(start, name).toBeGreaterThan(-1);
  return sql.slice(start, sql.indexOf(';', start));
}

describe('070 lead simulations migration', () => {
  it('creates the simulation, expense and settings tables', () => {
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS lead_simulations');
    expect(sql).toContain(
      'CREATE TABLE IF NOT EXISTS lead_simulation_expenses'
    );
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS lead_settings');
    expect(sql).toMatch(/UNIQUE \(account_id, code\)/);
    expect(sql).toMatch(
      /code ~ '\^FD-\[ABCDEFGHJKLMNPQRSTUVWXYZ23456789\]\{4\}\$'/
    );
  });

  it('keeps deal_id nullable and contact_id required', () => {
    const dealLine = sql.split('\n').find((line) => line.includes('deal_id'));
    expect(dealLine).toBeDefined();
    expect(dealLine).not.toMatch(/NOT NULL/);
    expect(sql).toMatch(/contact_id\s+UUID NOT NULL/);
  });

  it('lets account members read and does not grant client writes', () => {
    for (const table of [
      'lead_simulations',
      'lead_simulation_expenses',
      'lead_settings',
    ]) {
      expect(sql).toContain(`ALTER TABLE ${table} ENABLE ROW LEVEL SECURITY`);
      expect(sql).toContain(
        `REVOKE INSERT, UPDATE, DELETE ON TABLE ${table} FROM anon, authenticated`
      );
    }
    expect(policy('lead_simulations_select')).toContain(
      'is_account_member(account_id)'
    );
    expect(policy('lead_settings_select')).toContain(
      'is_account_member(account_id)'
    );
    expect(policy('lead_simulation_expenses_select')).toContain(
      'is_account_member(lead_simulations.account_id)'
    );
    const policies = sql.match(/CREATE POLICY[\s\S]*?;/g) ?? [];
    expect(policies.length).toBeGreaterThan(0);
    for (const statement of policies) {
      expect(statement).toMatch(/\bFOR SELECT\b/i);
      expect(statement).not.toMatch(/\bFOR\s+(INSERT|UPDATE|DELETE)\b/i);
    }
  });

  it('checks the same expense vocabulary the landing sends', () => {
    for (const value of [
      ...EXPENSE_CATEGORIES,
      ...RENEWAL_OPTIONS,
      ...PERIODICITY_OPTIONS,
    ]) {
      expect(sql).toContain(`'${value}'`);
    }
  });
});
