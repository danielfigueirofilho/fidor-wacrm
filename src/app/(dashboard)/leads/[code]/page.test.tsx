import { beforeEach, describe, expect, it, vi } from 'vitest';

type Row = Record<string, unknown>;

const harness = vi.hoisted(() => {
  const rows: Row[] = [];

  function supabase() {
    return {
      from() {
        const filters: { col: string; value: unknown }[] = [];
        const builder = {
          select() {
            return builder;
          },
          eq(col: string, value: unknown) {
            filters.push({ col, value });
            return builder;
          },
          then(resolve: (value: { data: Row[]; error: null }) => unknown) {
            const data = rows.filter((row) =>
              filters.every((filter) => row[filter.col] === filter.value)
            );
            return Promise.resolve({ data, error: null }).then(resolve);
          },
        };
        return builder;
      },
    };
  }

  return { rows, supabase };
});

vi.mock('@/lib/auth/account', () => ({
  getCurrentAccount: async () => ({
    supabase: harness.supabase(),
    accountId: 'account-a',
    userId: 'user-1',
    role: 'agent',
    account: { id: 'account-a', name: 'Fidor' },
  }),
}));

vi.mock('next/navigation', () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
}));

import LeadCodePage from './page';

describe('/leads/[code]', () => {
  beforeEach(() => {
    harness.rows.length = 0;
    harness.rows.push(
      {
        account_id: 'account-a',
        code: 'FD-7K2Q',
        contact_id: 'contact-2',
      },
      {
        account_id: 'account-b',
        code: 'FD-9ZZZ',
        contact_id: 'contact-9',
      }
    );
  });

  it('sends a code from this account to that simulation’s contact', async () => {
    await expect(
      LeadCodePage({ params: Promise.resolve({ code: 'fd-7k2q' }) })
    ).rejects.toThrow('REDIRECT:/contacts?contact=contact-2');
  });

  it('shows a notice when the code is missing or belongs to another account', async () => {
    const missing = await LeadCodePage({
      params: Promise.resolve({ code: 'FD-NONE' }),
    });
    const foreign = await LeadCodePage({
      params: Promise.resolve({ code: 'FD-9ZZZ' }),
    });

    expect(missing).toBeTruthy();
    expect(foreign).toBeTruthy();
  });
});
