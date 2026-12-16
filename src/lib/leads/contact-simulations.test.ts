import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';

import {
  findSimulationContactId,
  loadContactSimulations,
  loadConversationSimulations,
  messageTextsContainingCodes,
} from './contact-simulations';

type Row = Record<string, unknown>;

function fakeDb(
  tables: Record<string, Row[]>,
  failingTable?: string
): SupabaseClient {
  return {
    from(table: string) {
      const filters: { kind: 'eq' | 'in'; col: string; value: unknown }[] = [];
      const builder = {
        select() {
          return builder;
        },
        eq(col: string, value: unknown) {
          filters.push({ kind: 'eq', col, value });
          return builder;
        },
        in(col: string, value: unknown) {
          filters.push({ kind: 'in', col, value });
          return builder;
        },
        order() {
          return builder;
        },
        then(
          resolve: (value: {
            data: Row[] | null;
            error: { message: string } | null;
          }) => unknown
        ) {
          if (table === failingTable) {
            return Promise.resolve({
              data: null,
              error: { message: 'read failed' },
            }).then(resolve);
          }
          const data = (tables[table] ?? []).filter((row) =>
            filters.every((filter) =>
              filter.kind === 'eq'
                ? row[filter.col] === filter.value
                : Array.isArray(filter.value) &&
                  filter.value.includes(row[filter.col])
            )
          );
          return Promise.resolve({ data, error: null }).then(resolve);
        },
      };
      return builder;
    },
  } as unknown as SupabaseClient;
}

describe('loadContactSimulations', () => {
  it('returns that contact’s simulations, newest first, with expenses in position order', async () => {
    const db = fakeDb({
      lead_simulations: [
        {
          id: 'old',
          contact_id: 'contact-1',
          code: 'FD-OLD1',
          submitted_at: '2026-01-02T12:00:00.000Z',
          contact_name: 'Ana Lima',
          company: 'Lima Ltda',
          email: 'ana@lima.test',
          phone: '11987654321',
          utm_source: null,
          utm_medium: null,
          utm_campaign: null,
          utm_term: null,
          utm_content: null,
          referrer: null,
          landing_path: null,
        },
        {
          id: 'new',
          contact_id: 'contact-1',
          code: 'FD-NEW2',
          submitted_at: '2026-06-15T12:00:00.000Z',
          contact_name: 'Ana Lima',
          company: 'Lima Ltda',
          email: 'ana@lima.test',
          phone: '11999998888',
          utm_source: 'google',
          utm_medium: 'cpc',
          utm_campaign: 'verao',
          utm_term: 'seguro',
          utm_content: 'banner',
          referrer: 'https://blog.example/post',
          landing_path: '/simulacao',
        },
        {
          id: 'other',
          contact_id: 'contact-2',
          code: 'FD-OTHR',
          submitted_at: '2026-07-01T12:00:00.000Z',
          contact_name: 'Outra',
          company: 'Outra Ltda',
          email: 'outra@test',
          phone: '11888887777',
          utm_source: null,
          utm_medium: null,
          utm_campaign: null,
          utm_term: null,
          utm_content: null,
          referrer: null,
          landing_path: null,
        },
      ],
      lead_simulation_expenses: [
        {
          simulation_id: 'new',
          position: 1,
          category: 'Frota',
          supplier: 'Porto',
          renewal: 'Não sei',
          periodicity: 'Mensal',
          value_cents: 80000,
          installments: null,
        },
        {
          simulation_id: 'new',
          position: 0,
          category: 'Plano de saúde',
          supplier: 'Unimed',
          renewal: 'Em até 1 mês',
          periodicity: 'Parcelado',
          value_cents: 150050,
          installments: 6,
        },
        {
          simulation_id: 'other',
          position: 0,
          category: 'Cyber',
          supplier: 'Alheio',
          renewal: 'Não sei',
          periodicity: 'Anual',
          value_cents: 100,
          installments: null,
        },
      ],
    });

    const simulations = await loadContactSimulations(db, 'contact-1');

    expect(simulations.map((simulation) => simulation.code)).toEqual([
      'FD-NEW2',
      'FD-OLD1',
    ]);
    expect(simulations[0]).toMatchObject({
      id: 'new',
      submittedAt: '2026-06-15T12:00:00.000Z',
      contactName: 'Ana Lima',
      company: 'Lima Ltda',
      email: 'ana@lima.test',
      phone: '11999998888',
      origin: {
        utmSource: 'google',
        utmMedium: 'cpc',
        utmCampaign: 'verao',
        utmTerm: 'seguro',
        utmContent: 'banner',
        referrer: 'https://blog.example/post',
        landingPath: '/simulacao',
      },
    });
    expect(simulations[0].expenses).toEqual([
      {
        position: 0,
        category: 'Plano de saúde',
        supplier: 'Unimed',
        renewal: 'Em até 1 mês',
        periodicity: 'Parcelado',
        valueCents: 150050,
        installments: 6,
      },
      {
        position: 1,
        category: 'Frota',
        supplier: 'Porto',
        renewal: 'Não sei',
        periodicity: 'Mensal',
        valueCents: 80000,
        installments: null,
      },
    ]);
    expect(simulations[1].expenses).toEqual([]);
    expect(JSON.stringify(simulations)).not.toContain('FD-OTHR');
    expect(JSON.stringify(simulations)).not.toContain('Alheio');
  });

  it('does not list a simulation whose contact was deleted on that contact', async () => {
    const db = fakeDb({
      lead_simulations: [
        simulationRow({
          id: 'kept',
          code: 'FD-2ABC',
          contact_id: 'contact-1',
        }),
        simulationRow({
          id: 'orphaned',
          code: 'FD-ORPH',
          contact_id: null,
          contact_name: 'Marina Dias',
        }),
      ],
      lead_simulation_expenses: [],
    });

    const simulations = await loadContactSimulations(db, 'contact-1');

    expect(simulations.map((simulation) => simulation.code)).toEqual([
      'FD-2ABC',
    ]);
  });

  it('returns nothing when the contact has no simulations', async () => {
    const db = fakeDb({ lead_simulations: [], lead_simulation_expenses: [] });
    expect(await loadContactSimulations(db, 'contact-1')).toEqual([]);
  });

  it('returns nothing when the read fails, so the panel stays hidden', async () => {
    const db = fakeDb(
      {
        lead_simulations: [
          {
            id: 'new',
            contact_id: 'contact-1',
            code: 'FD-NEW2',
            submitted_at: '2026-06-15T12:00:00.000Z',
            contact_name: 'Ana Lima',
            company: 'Lima Ltda',
            email: 'ana@lima.test',
            phone: '11999998888',
            utm_source: null,
            utm_medium: null,
            utm_campaign: null,
            utm_term: null,
            utm_content: null,
            referrer: null,
            landing_path: null,
          },
        ],
      },
      'lead_simulations'
    );
    expect(await loadContactSimulations(db, 'contact-1')).toEqual([]);
  });
});

function simulationRow(overrides: Row): Row {
  return {
    id: 'sim',
    account_id: 'account-a',
    contact_id: 'contact-1',
    code: 'FD-2ABC',
    submitted_at: '2026-01-02T12:00:00.000Z',
    contact_name: 'Ana Lima',
    company: 'Lima Ltda',
    email: 'ana@lima.test',
    phone: '11987654321',
    utm_source: null,
    utm_medium: null,
    utm_campaign: null,
    utm_term: null,
    utm_content: null,
    referrer: null,
    landing_path: null,
    ...overrides,
  };
}

describe('loadConversationSimulations', () => {
  it('includes the contact’s simulations and a same-account code from the messages, and drops a code from another account', async () => {
    const db = fakeDb({
      lead_simulations: [
        simulationRow({
          id: 'own',
          code: 'FD-2ABC',
          contact_id: 'contact-1',
          submitted_at: '2026-01-02T12:00:00.000Z',
        }),
        simulationRow({
          id: 'mentioned',
          code: 'FD-7K2Q',
          contact_id: 'contact-2',
          submitted_at: '2026-06-15T12:00:00.000Z',
          contact_name: 'Bruno',
        }),
        simulationRow({
          id: 'foreign',
          code: 'FD-9ZZZ',
          account_id: 'account-b',
          contact_id: 'contact-9',
          submitted_at: '2026-07-01T12:00:00.000Z',
          contact_name: 'Outra conta',
        }),
        simulationRow({
          id: 'unmentioned',
          code: 'FD-4HJK',
          contact_id: 'contact-3',
          contact_name: 'Não citado',
        }),
      ],
      lead_simulation_expenses: [],
    });

    const simulations = await loadConversationSimulations(db, {
      accountId: 'account-a',
      contactId: 'contact-1',
      messageTexts: ['Olá, segue o código FD-7K2Q e também FD-9ZZZ'],
    });

    expect(simulations.map((simulation) => simulation.code)).toEqual([
      'FD-7K2Q',
      'FD-2ABC',
    ]);
    expect(
      simulations.find((simulation) => simulation.code === 'FD-7K2Q')
        ?.belongsToAnotherContact
    ).toBe(true);
    expect(
      simulations.find((simulation) => simulation.code === 'FD-2ABC')
        ?.belongsToAnotherContact
    ).toBe(false);
    expect(
      simulations.find((simulation) => simulation.code === 'FD-7K2Q')
        ?.contactDeleted
    ).toBe(false);
  });

  it('marks a cited simulation whose contact was deleted, and does not call it another contact', async () => {
    const db = fakeDb({
      lead_simulations: [
        simulationRow({
          id: 'own',
          code: 'FD-2ABC',
          contact_id: 'contact-1',
        }),
        simulationRow({
          id: 'orphaned',
          code: 'FD-ABCD',
          contact_id: null,
          contact_name: 'Marina Dias',
          company: 'Dias SA',
          email: 'marina@dias.test',
          phone: '11988880001',
        }),
      ],
      lead_simulation_expenses: [],
    });

    const simulations = await loadConversationSimulations(db, {
      accountId: 'account-a',
      contactId: 'contact-1',
      messageTexts: ['o código FD-ABCD ficou sem contato'],
    });
    const orphaned = simulations.find(
      (simulation) => simulation.code === 'FD-ABCD'
    );

    expect(orphaned?.contactName).toBe('Marina Dias');
    expect(orphaned?.company).toBe('Dias SA');
    expect(orphaned?.email).toBe('marina@dias.test');
    expect(orphaned?.phone).toBe('11988880001');
    expect(orphaned?.contactDeleted).toBe(true);
    expect(orphaned?.belongsToAnotherContact).toBe(false);
  });
});

describe('findSimulationContactId', () => {
  it('returns the contact of this account’s code and nothing for another account or a missing code', async () => {
    const db = fakeDb({
      lead_simulations: [
        simulationRow({
          id: 'here',
          code: 'FD-7K2Q',
          account_id: 'account-a',
          contact_id: 'contact-2',
        }),
        simulationRow({
          id: 'there',
          code: 'FD-9ZZZ',
          account_id: 'account-b',
          contact_id: 'contact-9',
        }),
      ],
    });

    expect(await findSimulationContactId(db, 'account-a', 'fd-7k2q')).toBe(
      'contact-2'
    );
    expect(
      await findSimulationContactId(db, 'account-a', 'FD-9ZZZ')
    ).toBeNull();
    expect(
      await findSimulationContactId(db, 'account-a', 'FD-NONE')
    ).toBeNull();
  });
});

describe('messageTextsContainingCodes', () => {
  it('reads only messages that can hold a code, oldest first', async () => {
    const messages = [
      { conversation_id: 'conv-1', content_text: 'oi', created_at: '1' },
      {
        conversation_id: 'conv-1',
        content_text: 'código FD-7K2Q',
        created_at: '3',
      },
      {
        conversation_id: 'conv-1',
        content_text: 'antes FD-2ABC',
        created_at: '2',
      },
      {
        conversation_id: 'conv-2',
        content_text: 'outro FD-9ZZZ',
        created_at: '0',
      },
    ];
    const db = {
      from(table: string) {
        const filters: { kind: 'eq' | 'ilike'; col: string; value: unknown }[] =
          [];
        let orderCol: string | null = null;
        const builder = {
          select() {
            return builder;
          },
          eq(col: string, value: unknown) {
            filters.push({ kind: 'eq', col, value });
            return builder;
          },
          ilike(col: string, value: unknown) {
            filters.push({ kind: 'ilike', col, value });
            return builder;
          },
          order(col: string) {
            orderCol = col;
            return builder;
          },
          then(
            resolve: (value: { data: Row[] | null; error: null }) => unknown
          ) {
            if (table !== 'messages') {
              return Promise.resolve({ data: [], error: null }).then(resolve);
            }
            let data = messages.filter((row) =>
              filters.every((filter) => {
                if (filter.kind === 'eq')
                  return row[filter.col as 'conversation_id'] === filter.value;
                const needle = String(filter.value)
                  .replaceAll('%', '')
                  .toLowerCase();
                return String(row[filter.col as 'content_text'] ?? '')
                  .toLowerCase()
                  .includes(needle);
              })
            );
            if (orderCol === 'created_at') {
              data = [...data].sort((a, b) =>
                a.created_at.localeCompare(b.created_at)
              );
            }
            return Promise.resolve({ data, error: null }).then(resolve);
          },
        };
        return builder;
      },
    } as unknown as SupabaseClient;

    expect(await messageTextsContainingCodes(db, 'conv-1')).toEqual([
      'antes FD-2ABC',
      'código FD-7K2Q',
    ]);
  });
});
