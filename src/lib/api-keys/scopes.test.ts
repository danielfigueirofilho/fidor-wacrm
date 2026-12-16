import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  API_SCOPES,
  SCOPE_DESCRIPTIONS,
  hasScope,
  isApiScope,
  normalizeScopes,
} from './scopes';

describe('isApiScope', () => {
  it('accepts every declared scope', () => {
    for (const s of API_SCOPES) expect(isApiScope(s)).toBe(true);
  });

  it('rejects unknown strings and non-strings', () => {
    expect(isApiScope('messages:delete')).toBe(false);
    expect(isApiScope('')).toBe(false);
    expect(isApiScope(null)).toBe(false);
    expect(isApiScope(42)).toBe(false);
  });
});

describe('normalizeScopes', () => {
  it('passes a valid list through, de-duplicated', () => {
    expect(
      normalizeScopes(['messages:send', 'messages:send', 'contacts:read'])
    ).toEqual(['messages:send', 'contacts:read']);
  });

  it('treats an empty array as valid (key with no scopes)', () => {
    expect(normalizeScopes([])).toEqual([]);
  });

  it('returns null if any entry is not a known scope', () => {
    expect(normalizeScopes(['messages:send', 'bogus'])).toBeNull();
  });

  it('returns null for non-array input', () => {
    expect(normalizeScopes('messages:send')).toBeNull();
    expect(normalizeScopes(undefined)).toBeNull();
  });
});

describe('hasScope', () => {
  it('is true when the scope is present', () => {
    expect(hasScope(['messages:send', 'contacts:read'], 'contacts:read')).toBe(
      true
    );
  });

  it('is false when the scope is absent or the list is empty', () => {
    expect(hasScope(['messages:send'], 'contacts:read')).toBe(false);
    expect(hasScope([], 'messages:send')).toBe(false);
  });
});

describe('SCOPE_DESCRIPTIONS', () => {
  it('has a description for every scope', () => {
    for (const s of API_SCOPES) {
      expect(SCOPE_DESCRIPTIONS[s]).toBeTruthy();
    }
  });
});

describe('leads:write', () => {
  it('is a grantable scope', () => {
    expect(isApiScope('leads:write')).toBe(true);
    expect(normalizeScopes(['leads:write'])).toEqual(['leads:write']);
    expect(hasScope(['leads:write'], 'leads:write')).toBe(true);
  });

  it('has a Portuguese description and an English one', () => {
    const read = (locale: string) =>
      JSON.parse(
        readFileSync(join(process.cwd(), 'messages', `${locale}.json`), 'utf8')
      ) as {
        Settings: { apiKeys: { scopeLeadsWrite: string } };
      };
    const en = read('en').Settings.apiKeys.scopeLeadsWrite;
    const pt = read('pt').Settings.apiKeys.scopeLeadsWrite;
    expect(en).toMatch(/simulation/i);
    expect(pt).toMatch(/simula/);
    expect(pt).not.toBe(en);
  });
});
