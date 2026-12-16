import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { forbidden } from '@/lib/api/v1/respond';
import * as simulationCode from '@/lib/leads/simulation-code';

const mocks = vi.hoisted(() => ({
  requireApiKey: vi.fn(),
  addContactTags: vi.fn(),
  resolveAuditUserId: vi.fn(async () => 'owner-1'),
}));

vi.mock('@/lib/auth/api-context', () => ({
  requireApiKey: (...args: unknown[]) => mocks.requireApiKey(...args),
}));

vi.mock('@/lib/api/v1/contacts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api/v1/contacts')>();
  return {
    ...actual,
    addContactTags: mocks.addContactTags,
    resolveAuditUserId: mocks.resolveAuditUserId,
  };
});

import { simulationAnnualCents } from '@/lib/leads/annual-total';
import { appendSimulationNote } from '@/lib/leads/simulation-note';
import { POST } from './route';

type Row = Record<string, unknown>;

interface Memory {
  db: SupabaseClient;
  tables: Record<string, Row[]>;
  attempts: string[];
  flags: { failExpenses: boolean };
}

const UNIQUES: Record<string, string[][]> = {
  contacts: [['account_id', 'phone_normalized']],
  lead_settings: [['account_id']],
  lead_simulations: [['account_id', 'code']],
};

function createMemory(): Memory {
  const tables: Record<string, Row[]> = {
    contacts: [],
    accounts: [{ id: 'acc-1', default_currency: 'USD' }],
    pipelines: [],
    pipeline_stages: [],
    deals: [],
    lead_settings: [],
    lead_simulations: [],
    lead_simulation_expenses: [],
  };
  const attempts: string[] = [];
  const flags = { failExpenses: false };

  function insertRow(
    table: string,
    row: Row
  ): { data: Row | null; error: { code: string; message?: string } | null } {
    const stored: Row = { ...row };
    if (stored.id == null) stored.id = `${table}-${tables[table].length + 1}`;
    if (
      table === 'contacts' &&
      stored.phone_normalized == null &&
      typeof stored.phone === 'string'
    ) {
      stored.phone_normalized = stored.phone.replace(/\D/g, '');
    }
    if (table === 'lead_simulations' && typeof stored.code === 'string') {
      attempts.push(stored.code);
    }
    if (table === 'lead_simulation_expenses' && flags.failExpenses) {
      return {
        data: null,
        error: { code: '23514', message: 'expense failed' },
      };
    }
    for (const cols of UNIQUES[table] ?? []) {
      const clash = tables[table].some((existing) =>
        cols.every((col) => existing[col] === stored[col])
      );
      if (clash) return { data: null, error: { code: '23505' } };
    }
    tables[table].push(stored);
    return { data: stored, error: null };
  }

  const tails = new Map<string, Promise<void>>();

  function exclusive<T>(key: string, task: () => Promise<T>): Promise<T> {
    const previous = tails.get(key) ?? Promise.resolve();
    const run = previous.then(task, task);
    tails.set(
      key,
      run.then(
        () => undefined,
        () => undefined
      )
    );
    return run;
  }

  function findOpenDeal(args: Record<string, unknown>): Row | undefined {
    const open = tables.deals
      .filter(
        (row) =>
          row.account_id === args.p_account_id &&
          row.contact_id === args.p_contact_id &&
          row.pipeline_id === args.p_pipeline_id &&
          row.status === 'open'
      )
      .sort((a, b) =>
        String(b.created_at ?? '').localeCompare(String(a.created_at ?? ''))
      );
    return open[0];
  }

  function insertOpenDeal(args: Record<string, unknown>) {
    return insertRow('deals', {
      account_id: args.p_account_id,
      user_id: args.p_user_id,
      pipeline_id: args.p_pipeline_id,
      stage_id: args.p_stage_id,
      contact_id: args.p_contact_id,
      title: args.p_title,
      value: 0,
      currency: 'BRL',
      status: 'open',
      created_at: new Date().toISOString(),
    });
  }

  function writeSimulation(args: Record<string, unknown>, dealId: unknown) {
    const created = insertRow('lead_simulations', {
      account_id: args.p_account_id,
      contact_id: args.p_contact_id,
      deal_id: dealId,
      code: args.p_code,
      contact_name: args.p_contact_name,
      company: args.p_company,
      email: args.p_email,
      phone: args.p_phone,
      utm_source: args.p_utm_source,
      utm_medium: args.p_utm_medium,
      utm_campaign: args.p_utm_campaign,
      utm_term: args.p_utm_term,
      utm_content: args.p_utm_content,
      referrer: args.p_referrer,
      landing_path: args.p_landing_path,
      submitted_at: args.p_submitted_at,
    });
    if (created.error || !created.data) {
      return { data: null, error: created.error };
    }
    const simulationId = created.data.id;
    const expenses = (args.p_expenses as Row[]) ?? [];
    for (const expense of expenses) {
      const saved = insertRow('lead_simulation_expenses', {
        ...expense,
        simulation_id: simulationId,
      });
      if (saved.error) {
        tables.lead_simulations = tables.lead_simulations.filter(
          (row) => row.id !== simulationId
        );
        tables.lead_simulation_expenses =
          tables.lead_simulation_expenses.filter(
            (row) => row.simulation_id !== simulationId
          );
        return { data: null, error: saved.error };
      }
    }
    const deal = tables.deals.find(
      (row) =>
        row.id === dealId &&
        row.account_id === args.p_account_id &&
        row.contact_id === args.p_contact_id &&
        row.status === 'open'
    );
    if (deal) {
      deal.value =
        simulationAnnualCents(
          expenses.map((expense) => ({
            periodicity: String(expense.periodicity),
            valueCents: Number(expense.value_cents),
            installments:
              expense.installments == null
                ? null
                : Number(expense.installments),
          }))
        ) / 100;
      deal.currency = 'BRL';
      deal.notes = appendSimulationNote(
        typeof deal.notes === 'string' ? deal.notes : null,
        String(args.p_code)
      );
    }
    return {
      data: { id: simulationId, code: args.p_code },
      error: null,
    };
  }

  function rpc(fn: string, args: Record<string, unknown>) {
    if (fn === 'ensure_lead_funnel') {
      const accountId = args.p_account_id as string;
      return exclusive(`funnel:${accountId}`, async () => {
        await Promise.resolve();
        const existing = tables.lead_settings.find(
          (row) => row.account_id === accountId
        );
        if (existing) return { data: existing.pipeline_id, error: null };

        const created = insertRow('pipelines', {
          user_id: args.p_user_id,
          account_id: accountId,
          name: args.p_name,
        });
        const pipelineId = created.data?.id;
        const stages = args.p_stages as Array<{
          name: string;
          color: string;
        }>;
        for (let position = 0; position < stages.length; position += 1) {
          insertRow('pipeline_stages', {
            pipeline_id: pipelineId,
            name: stages[position].name,
            color: stages[position].color,
            position,
          });
        }
        const saved = insertRow('lead_settings', {
          account_id: accountId,
          pipeline_id: pipelineId,
        });
        if (saved.error) {
          tables.pipelines = tables.pipelines.filter(
            (row) => row.id !== pipelineId
          );
          tables.pipeline_stages = tables.pipeline_stages.filter(
            (row) => row.pipeline_id !== pipelineId
          );
          const winner = tables.lead_settings.find(
            (row) => row.account_id === accountId
          );
          return { data: winner?.pipeline_id ?? null, error: null };
        }
        return { data: pipelineId, error: null };
      });
    }

    if (fn === 'open_lead_deal') {
      return exclusive(
        `deal:${args.p_account_id}:${args.p_contact_id}`,
        async () => {
          await Promise.resolve();
          const open = findOpenDeal(args);
          if (open) return { data: open.id, error: null };
          const created = insertOpenDeal(args);
          return { data: created.data?.id ?? null, error: created.error };
        }
      );
    }

    if (fn === 'insert_lead_simulation') {
      return exclusive(
        `deal:${args.p_account_id}:${args.p_contact_id}`,
        async () => {
          await Promise.resolve();
          return writeSimulation(args, args.p_deal_id);
        }
      );
    }

    // Card and simulation commit together. A failure drops a card this
    // call just opened and leaves an older card's value and notes alone.
    if (fn === 'store_lead_simulation') {
      return exclusive(
        `deal:${args.p_account_id}:${args.p_contact_id}`,
        async () => {
          await Promise.resolve();
          const open = findOpenDeal(args);
          const created = open ? null : insertOpenDeal(args);
          const dealId = open?.id ?? created?.data?.id;
          if (!dealId) return { data: null, error: created?.error ?? null };
          const stored = writeSimulation(args, dealId);
          if (stored.error || !stored.data) {
            if (created?.data?.id) {
              tables.deals = tables.deals.filter(
                (row) => row.id !== created.data?.id
              );
            }
            return { data: null, error: stored.error };
          }
          return {
            data: { ...stored.data, deal_id: dealId },
            error: null,
          };
        }
      );
    }

    throw new Error(`unexpected rpc ${fn}`);
  }

  function from(table: string) {
    if (!tables[table]) throw new Error(`unexpected table ${table}`);
    let op: 'select' | 'insert' = 'select';
    let payload: Row | Row[] | null = null;
    const filters: { col: string; op: 'eq' | 'in'; value: unknown }[] = [];
    let orderCol: string | null = null;
    let orderAsc = true;
    let limitN: number | null = null;

    const matching = () => {
      let rows = tables[table].filter((row) =>
        filters.every((filter) =>
          filter.op === 'eq'
            ? row[filter.col] === filter.value
            : (filter.value as unknown[]).includes(row[filter.col])
        )
      );
      if (orderCol) {
        const col = orderCol;
        rows = [...rows].sort((a, b) => {
          const av = a[col];
          const bv = b[col];
          if (av === bv) return 0;
          const cmp =
            typeof av === 'number' && typeof bv === 'number'
              ? av - bv
              : String(av).localeCompare(String(bv));
          return orderAsc ? cmp : -cmp;
        });
      }
      if (limitN != null) rows = rows.slice(0, limitN);
      return rows;
    };

    const execute = () => {
      if (op === 'insert') {
        const rows = Array.isArray(payload) ? payload : [payload as Row];
        let first: Row | null = null;
        for (const row of rows) {
          const result = insertRow(table, row);
          if (result.error) return { data: null, error: result.error };
          first ??= result.data;
        }
        return { data: first, error: null };
      }
      return { data: matching(), error: null };
    };

    const builder = {
      select() {
        return builder;
      },
      insert(row: Row | Row[]) {
        op = 'insert';
        payload = row;
        return builder;
      },
      eq(col: string, value: unknown) {
        filters.push({ col, op: 'eq', value });
        return builder;
      },
      in(col: string, value: unknown[]) {
        filters.push({ col, op: 'in', value });
        return builder;
      },
      order(col: string, options?: { ascending?: boolean }) {
        orderCol = col;
        orderAsc = options?.ascending !== false;
        return builder;
      },
      limit(count: number) {
        limitN = count;
        return builder;
      },
      maybeSingle() {
        const result = execute();
        const rows = (result.data as Row[] | null) ?? [];
        return Promise.resolve({ data: rows[0] ?? null, error: result.error });
      },
      single() {
        const result = execute();
        if (op === 'insert') return Promise.resolve(result);
        const rows = (result.data as Row[] | null) ?? [];
        return Promise.resolve({ data: rows[0] ?? null, error: result.error });
      },
      then(
        onFulfilled: (value: { data: unknown; error: unknown }) => unknown,
        onRejected?: (reason: unknown) => unknown
      ) {
        return Promise.resolve().then(execute).then(onFulfilled, onRejected);
      },
    };
    return builder;
  }

  return {
    db: { from, rpc } as unknown as SupabaseClient,
    tables,
    attempts,
    flags,
  };
}

const CODE = /^FD-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}$/;

function validBody(): {
  expenses: Array<{
    type: string;
    renewal: string;
    periodicity: string;
    valueCents: number;
    supplier: string;
    installments?: number;
  }>;
  name: string;
  company: string;
  email: string;
  phone: string;
  utm?: {
    source: string;
    medium: string;
    campaign: string;
    term: string;
    content: string;
  };
  referrer?: string;
  landingPath?: string;
} {
  return {
    expenses: [
      {
        type: 'Plano de saúde',
        renewal: 'Em até 1 mês',
        periodicity: 'Mensal',
        valueCents: 150000,
        supplier: ' Unimed ',
      },
      {
        type: 'Frota',
        renewal: 'Não sei',
        periodicity: 'Parcelado',
        valueCents: 20000,
        installments: 10,
        supplier: 'Porto',
      },
    ],
    name: '  Ana Lima  ',
    company: 'Lima Ltda',
    email: 'ana@lima.example',
    phone: '11987654321',
    utm: {
      source: 'google',
      medium: 'cpc',
      campaign: 'plus',
      term: 'folego',
      content: 'hero',
    },
    referrer: 'https://www.google.com/',
    landingPath: '/simulacao',
  };
}

function post(body: unknown) {
  return new Request('https://crm.test/api/v1/leads/simulations', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

let memory: Memory;

beforeEach(() => {
  delete process.env.NEXT_PUBLIC_SITE_URL;
  memory = createMemory();
  mocks.addContactTags.mockReset();
  mocks.addContactTags.mockResolvedValue(undefined);
  mocks.resolveAuditUserId.mockResolvedValue('owner-1');
  mocks.requireApiKey.mockReset();
  mocks.requireApiKey.mockImplementation(async () => ({
    supabase: memory.db,
    accountId: 'acc-1',
  }));
});

describe('POST /api/v1/leads/simulations', () => {
  it('creates a contact, tags it, opens a deal and stores the raw simulation', async () => {
    const res = await POST(post(validBody()));
    const json = await res.json();

    expect(res.status).toBe(201);
    expect(json.data.code).toMatch(CODE);
    expect(json.data.isNewContact).toBe(true);
    expect(json.data.contactUrl).toBe(
      `https://crm.test/contacts?contact=${json.data.contactId}`
    );

    const contact = memory.tables.contacts[0];
    expect(contact).toMatchObject({
      phone: '5511987654321',
      name: 'Ana Lima',
      email: 'ana@lima.example',
      company: 'Lima Ltda',
    });
    expect(json.data.contactId).toBe(contact.id);
    expect(mocks.addContactTags).toHaveBeenCalledWith(
      memory.db,
      'acc-1',
      'owner-1',
      contact.id,
      ['lead-site']
    );

    expect(memory.tables.pipelines.map((row) => row.name)).toEqual([
      'Leads do site',
    ]);
    const stages = [...memory.tables.pipeline_stages].sort(
      (a, b) => Number(a.position) - Number(b.position)
    );
    expect(stages.map((stage) => stage.name)).toEqual([
      'Novo',
      'Simulação em cálculo',
      'Simulação enviada',
      'Documentos solicitados',
      'Análise e proposta',
      'Cliente',
      'Perdido',
    ]);

    expect(memory.tables.deals).toHaveLength(1);
    expect(memory.tables.deals[0]).toMatchObject({
      id: json.data.dealId,
      account_id: 'acc-1',
      contact_id: contact.id,
      pipeline_id: memory.tables.pipelines[0].id,
      stage_id: stages[0].id,
      title: 'Lima Ltda',
      value: 20000,
      currency: 'BRL',
      notes: `Simulação ${json.data.code}`,
      status: 'open',
    });

    expect(memory.tables.lead_simulations).toHaveLength(1);
    expect(memory.tables.lead_simulations[0]).toMatchObject({
      id: json.data.simulationId,
      account_id: 'acc-1',
      contact_id: contact.id,
      deal_id: json.data.dealId,
      code: json.data.code,
      contact_name: 'Ana Lima',
      company: 'Lima Ltda',
      email: 'ana@lima.example',
      phone: '11987654321',
      utm_source: 'google',
      utm_medium: 'cpc',
      utm_campaign: 'plus',
      utm_term: 'folego',
      utm_content: 'hero',
      referrer: 'https://www.google.com/',
      landing_path: '/simulacao',
    });
    expect(
      Date.parse(String(memory.tables.lead_simulations[0].submitted_at))
    ).not.toBeNaN();

    const expenses = [...memory.tables.lead_simulation_expenses].sort(
      (a, b) => Number(a.position) - Number(b.position)
    );
    expect(expenses).toMatchObject([
      {
        simulation_id: json.data.simulationId,
        position: 0,
        category: 'Plano de saúde',
        supplier: 'Unimed',
        renewal: 'Em até 1 mês',
        periodicity: 'Mensal',
        value_cents: 150000,
        installments: null,
      },
      {
        simulation_id: json.data.simulationId,
        position: 1,
        category: 'Frota',
        supplier: 'Porto',
        renewal: 'Não sei',
        periodicity: 'Parcelado',
        value_cents: 20000,
        installments: 10,
      },
    ]);
  });

  it('does not keep a card or a simulation when storing expenses fails', async () => {
    memory.flags.failExpenses = true;

    const res = await POST(post(validBody()));

    expect(res.status).toBe(500);
    expect(memory.tables.contacts).toHaveLength(1);
    expect(mocks.addContactTags).toHaveBeenCalled();
    expect(memory.tables.lead_simulations).toEqual([]);
    expect(memory.tables.lead_simulation_expenses).toEqual([]);
    expect(memory.tables.deals).toEqual([]);
  });

  it('does not change an open card when storing expenses fails', async () => {
    memory.flags.failExpenses = true;
    memory.tables.contacts.push({
      id: 'contact-old',
      account_id: 'acc-1',
      phone: '5511987654321',
      phone_normalized: '5511987654321',
      name: 'Antigo',
    });
    memory.tables.pipelines.push({
      id: 'pipe-1',
      account_id: 'acc-1',
      name: 'Leads do site',
    });
    memory.tables.lead_settings.push({
      account_id: 'acc-1',
      pipeline_id: 'pipe-1',
    });
    memory.tables.pipeline_stages.push({
      id: 'stage-novo',
      pipeline_id: 'pipe-1',
      name: 'Novo',
      position: 0,
    });
    memory.tables.deals.push({
      id: 'deal-open',
      account_id: 'acc-1',
      contact_id: 'contact-old',
      pipeline_id: 'pipe-1',
      stage_id: 'stage-novo',
      title: 'Antiga',
      value: 500,
      currency: 'BRL',
      notes: 'Ligar amanhã',
      status: 'open',
      created_at: '2026-06-01T00:00:00.000Z',
    });

    const res = await POST(post(validBody()));

    expect(res.status).toBe(500);
    expect(memory.tables.lead_simulations).toEqual([]);
    expect(memory.tables.deals).toEqual([
      expect.objectContaining({
        id: 'deal-open',
        title: 'Antiga',
        value: 500,
        currency: 'BRL',
        notes: 'Ligar amanhã',
        status: 'open',
      }),
    ]);
  });

  it('does not leave a card when every simulation code collides', async () => {
    memory.tables.lead_simulations.push({
      id: 'sim-old',
      account_id: 'acc-1',
      code: 'FD-7K2Q',
    });
    const spy = vi
      .spyOn(simulationCode, 'simulationCode')
      .mockReturnValue('FD-7K2Q');

    const res = await POST(post(validBody()));
    spy.mockRestore();

    expect(res.status).toBe(500);
    expect(memory.attempts).toHaveLength(8);
    expect(memory.tables.deals).toEqual([]);
    expect(memory.tables.lead_simulations).toEqual([
      expect.objectContaining({ id: 'sim-old', code: 'FD-7K2Q' }),
    ]);
  });

  it('recreates stage Novo when the site funnel has no stages', async () => {
    memory.tables.pipelines.push({
      id: 'pipe-1',
      account_id: 'acc-1',
      user_id: 'owner-1',
      name: 'Leads do site',
    });
    memory.tables.lead_settings.push({
      account_id: 'acc-1',
      pipeline_id: 'pipe-1',
    });

    const res = await POST(post(validBody()));

    expect(res.status).toBe(201);
    const stages = memory.tables.pipeline_stages.filter(
      (stage) => stage.pipeline_id === 'pipe-1'
    );
    expect(stages).toEqual([
      expect.objectContaining({
        name: 'Novo',
        color: '#3b82f6',
        position: 0,
      }),
    ]);
    expect(memory.tables.deals[0]?.stage_id).toBe(stages[0]?.id);
  });

  it('reuses the contact and the newest open deal in the site funnel', async () => {
    memory.tables.contacts.push({
      id: 'contact-old',
      account_id: 'acc-1',
      phone: '5511987654321',
      phone_normalized: '5511987654321',
      name: 'Antigo',
      email: 'old@example.com',
      company: 'Antiga',
    });
    memory.tables.pipelines.push({
      id: 'pipe-1',
      account_id: 'acc-1',
      user_id: 'owner-1',
      name: 'Leads do site',
    });
    memory.tables.lead_settings.push({
      account_id: 'acc-1',
      pipeline_id: 'pipe-1',
    });
    memory.tables.pipeline_stages.push(
      { id: 'stage-novo', pipeline_id: 'pipe-1', name: 'Novo', position: 0 },
      {
        id: 'stage-calc',
        pipeline_id: 'pipe-1',
        name: 'Simulação em cálculo',
        position: 1,
      }
    );
    memory.tables.deals.push(
      {
        id: 'deal-old',
        account_id: 'acc-1',
        contact_id: 'contact-old',
        pipeline_id: 'pipe-1',
        stage_id: 'stage-novo',
        status: 'open',
        created_at: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'deal-new',
        account_id: 'acc-1',
        contact_id: 'contact-old',
        pipeline_id: 'pipe-1',
        stage_id: 'stage-calc',
        status: 'open',
        created_at: '2026-06-01T00:00:00.000Z',
      }
    );

    const body = validBody();
    delete (body as { utm?: unknown }).utm;
    delete (body as { referrer?: unknown }).referrer;
    delete (body as { landingPath?: unknown }).landingPath;

    const res = await POST(post(body));
    const json = await res.json();

    expect(res.status).toBe(201);
    expect(json.data.isNewContact).toBe(false);
    expect(json.data.contactId).toBe('contact-old');
    expect(json.data.dealId).toBe('deal-new');
    expect(memory.tables.contacts).toHaveLength(1);
    expect(memory.tables.contacts[0].name).toBe('Antigo');
    expect(memory.tables.pipelines).toHaveLength(1);
    expect(memory.tables.deals).toHaveLength(2);
    expect(memory.tables.deals.find((deal) => deal.id === 'deal-new')).toMatchObject({
      value: 20000,
      currency: 'BRL',
      notes: `Simulação ${json.data.code}`,
    });
    expect(memory.tables.deals.find((deal) => deal.id === 'deal-old')).not.toMatchObject({
      value: 20000,
    });
    expect(memory.tables.lead_simulations[0]).toMatchObject({
      contact_name: 'Ana Lima',
      phone: '11987654321',
      utm_source: null,
      utm_medium: null,
      utm_campaign: null,
      utm_term: null,
      utm_content: null,
      referrer: null,
      landing_path: null,
      deal_id: 'deal-new',
    });
    expect(mocks.addContactTags).toHaveBeenCalledWith(
      memory.db,
      'acc-1',
      'owner-1',
      'contact-old',
      ['lead-site']
    );
  });

  it('opens a deal when the contact has none open in the site funnel', async () => {
    memory.tables.contacts.push({
      id: 'contact-old',
      account_id: 'acc-1',
      phone: '5511987654321',
      phone_normalized: '5511987654321',
      name: 'Antigo',
    });
    memory.tables.pipelines.push(
      { id: 'pipe-1', account_id: 'acc-1', name: 'Leads do site' },
      { id: 'pipe-other', account_id: 'acc-1', name: 'Vendas' }
    );
    memory.tables.lead_settings.push({
      account_id: 'acc-1',
      pipeline_id: 'pipe-1',
    });
    memory.tables.pipeline_stages.push({
      id: 'stage-novo',
      pipeline_id: 'pipe-1',
      name: 'Novo',
      position: 0,
    });
    memory.tables.deals.push({
      id: 'deal-won',
      account_id: 'acc-1',
      contact_id: 'contact-old',
      pipeline_id: 'pipe-1',
      status: 'won',
      created_at: '2026-06-01T00:00:00.000Z',
    });
    memory.tables.deals.push({
      id: 'deal-other',
      account_id: 'acc-1',
      contact_id: 'contact-old',
      pipeline_id: 'pipe-other',
      status: 'open',
      created_at: '2026-06-01T00:00:00.000Z',
    });

    const res = await POST(post(validBody()));
    const json = await res.json();

    expect(res.status).toBe(201);
    expect(json.data.isNewContact).toBe(false);
    expect(json.data.dealId).not.toBe('deal-won');
    expect(json.data.dealId).not.toBe('deal-other');
    const created = memory.tables.deals.find(
      (deal) => deal.id === json.data.dealId
    );
    expect(created).toMatchObject({
      pipeline_id: 'pipe-1',
      stage_id: 'stage-novo',
      contact_id: 'contact-old',
      status: 'open',
    });
    expect(memory.tables.pipelines).toHaveLength(2);
  });

  it('puts a new card on the first stage by position after the team edits stages', async () => {
    memory.tables.pipelines.push({
      id: 'pipe-1',
      account_id: 'acc-1',
      name: 'Funil comercial',
    });
    memory.tables.lead_settings.push({
      account_id: 'acc-1',
      pipeline_id: 'pipe-1',
    });
    memory.tables.pipeline_stages.push(
      {
        id: 'stage-added',
        pipeline_id: 'pipe-1',
        name: 'Recepção',
        position: 5,
      },
      {
        id: 'stage-renamed',
        pipeline_id: 'pipe-1',
        name: 'Em análise',
        position: 2,
      }
    );

    const res = await POST(post(validBody()));
    const json = await res.json();

    expect(res.status).toBe(201);
    expect(memory.tables.pipelines).toHaveLength(1);
    expect(memory.tables.pipelines[0].name).toBe('Funil comercial');
    expect(memory.tables.deals).toHaveLength(1);
    expect(memory.tables.deals[0]).toMatchObject({
      id: json.data.dealId,
      pipeline_id: 'pipe-1',
      stage_id: 'stage-renamed',
      contact_id: json.data.contactId,
      status: 'open',
    });
    expect(memory.tables.lead_simulations[0].deal_id).toBe(json.data.dealId);
  });

  it('reuses the funnel the first simulation created after the team renames it', async () => {
    const first = await POST(post(validBody()));
    const firstJson = await first.json();
    expect(first.status).toBe(201);
    const funnelId = memory.tables.pipelines[0].id;
    memory.tables.pipelines[0].name = 'Funil comercial';

    const second = await POST(
      post({
        ...validBody(),
        phone: '21987654321',
        company: 'Outra Ltda',
        email: 'outra@example.com',
      })
    );
    const json = await second.json();

    expect(second.status).toBe(201);
    expect(memory.tables.pipelines).toHaveLength(1);
    expect(memory.tables.pipelines[0]).toMatchObject({
      id: funnelId,
      name: 'Funil comercial',
    });
    expect(json.data.dealId).not.toBe(firstJson.data.dealId);
    const deal = memory.tables.deals.find(
      (row) => row.id === json.data.dealId
    );
    expect(deal).toMatchObject({
      pipeline_id: funnelId,
      title: 'Outra Ltda',
      status: 'open',
    });
    expect(memory.tables.lead_simulations[1].deal_id).toBe(json.data.dealId);
  });

  it('links a later simulation to the open deal after the team edits the funnel', async () => {
    memory.tables.contacts.push({
      id: 'contact-old',
      account_id: 'acc-1',
      phone: '5511987654321',
      phone_normalized: '5511987654321',
      name: 'Antigo',
    });
    memory.tables.pipelines.push({
      id: 'pipe-1',
      account_id: 'acc-1',
      name: 'Funil comercial',
    });
    memory.tables.lead_settings.push({
      account_id: 'acc-1',
      pipeline_id: 'pipe-1',
    });
    memory.tables.pipeline_stages.push(
      {
        id: 'stage-added',
        pipeline_id: 'pipe-1',
        name: 'Recepção',
        position: 0,
      },
      {
        id: 'stage-renamed',
        pipeline_id: 'pipe-1',
        name: 'Em análise',
        position: 2,
      }
    );
    memory.tables.deals.push({
      id: 'deal-open',
      account_id: 'acc-1',
      contact_id: 'contact-old',
      pipeline_id: 'pipe-1',
      stage_id: 'stage-renamed',
      status: 'open',
      created_at: '2026-06-01T00:00:00.000Z',
    });

    const res = await POST(post(validBody()));
    const json = await res.json();

    expect(res.status).toBe(201);
    expect(json.data.dealId).toBe('deal-open');
    expect(memory.tables.deals).toHaveLength(1);
    expect(memory.tables.pipelines).toHaveLength(1);
    expect(memory.tables.lead_simulations[0].deal_id).toBe('deal-open');
  });

  it('replaces the open card value and appends the new code under the team notes', async () => {
    memory.tables.contacts.push({
      id: 'contact-old',
      account_id: 'acc-1',
      phone: '5511987654321',
      phone_normalized: '5511987654321',
      name: 'Antigo',
    });
    memory.tables.pipelines.push({
      id: 'pipe-1',
      account_id: 'acc-1',
      name: 'Leads do site',
    });
    memory.tables.lead_settings.push({
      account_id: 'acc-1',
      pipeline_id: 'pipe-1',
    });
    memory.tables.pipeline_stages.push({
      id: 'stage-novo',
      pipeline_id: 'pipe-1',
      name: 'Novo',
      position: 0,
    });
    memory.tables.deals.push({
      id: 'deal-open',
      account_id: 'acc-1',
      contact_id: 'contact-old',
      pipeline_id: 'pipe-1',
      stage_id: 'stage-calc',
      title: 'Antiga',
      value: 10,
      currency: 'USD',
      notes: 'Ligar amanhã',
      status: 'open',
      created_at: '2026-06-01T00:00:00.000Z',
    });

    const first = await POST(post(validBody()));
    const firstJson = await first.json();
    expect(first.status).toBe(201);
    expect(firstJson.data.dealId).toBe('deal-open');
    expect(memory.tables.deals[0]).toMatchObject({
      title: 'Antiga',
      stage_id: 'stage-calc',
      value: 20000,
      currency: 'BRL',
      notes: `Ligar amanhã\nSimulação ${firstJson.data.code}`,
    });

    const second = await POST(
      post({
        ...validBody(),
        expenses: [
          {
            type: 'Cyber',
            renewal: 'Não sei',
            periodicity: 'Anual',
            valueCents: 50000,
            supplier: 'Outra',
          },
        ],
      })
    );
    const secondJson = await second.json();

    expect(second.status).toBe(201);
    expect(secondJson.data.dealId).toBe('deal-open');
    expect(memory.tables.deals).toHaveLength(1);
    expect(memory.tables.deals[0]).toMatchObject({
      title: 'Antiga',
      stage_id: 'stage-calc',
      value: 500,
      currency: 'BRL',
      notes: `Ligar amanhã\nSimulação ${firstJson.data.code}\nSimulação ${secondJson.data.code}`,
    });
  });

  it('opens one deal and one funnel when ten new-phone simulations arrive together', async () => {
    const responses = await Promise.all(
      Array.from({ length: 10 }, () => POST(post(validBody())))
    );
    const bodies = await Promise.all(responses.map((res) => res.json()));

    expect(responses).toHaveLength(10);
    expect(responses.every((res) => res.status === 201)).toBe(true);
    expect(memory.tables.contacts).toHaveLength(1);
    expect(memory.tables.pipelines).toHaveLength(1);
    expect(memory.tables.lead_settings).toHaveLength(1);
    expect(
      memory.tables.deals.filter((deal) => deal.status === 'open')
    ).toHaveLength(1);
    expect(new Set(bodies.map((body) => body.data.dealId)).size).toBe(1);
    expect(memory.tables.lead_simulations).toHaveLength(10);
    for (const row of memory.tables.lead_simulations) {
      expect(row.deal_id).toBe(bodies[0].data.dealId);
    }
    const deal = memory.tables.deals[0];
    const lines = String(deal.notes).split('\n');
    expect(deal.value).toBe(20000);
    expect(deal.currency).toBe('BRL');
    expect(lines).toHaveLength(10);
    expect(new Set(lines).size).toBe(10);
    expect(lines.every((line) => line.startsWith('Simulação FD-'))).toBe(true);
  });

  it('answers 400 and names the invalid phone without writing', async () => {
    const res = await POST(post({ ...validBody(), phone: '123' }));
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.error.code).toBe('bad_request');
    expect(json.error.fields).toEqual(['phone']);
    expect(memory.tables.contacts).toEqual([]);
    expect(mocks.addContactTags).not.toHaveBeenCalled();
  });

  it('names every invalid field', async () => {
    const res = await POST(
      post({
        expenses: [
          {
            type: 'Nope',
            renewal: 'logo',
            periodicity: 'Parcelado',
            valueCents: 0,
            supplier: '  ',
          },
        ],
        name: '  ',
        company: 'Lima Ltda',
        email: 'nope',
        phone: '1',
      })
    );
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.error.fields).toEqual(
      expect.arrayContaining([
        'expenses.0.type',
        'expenses.0.renewal',
        'expenses.0.installments',
        'expenses.0.valueCents',
        'expenses.0.supplier',
        'name',
        'email',
        'phone',
      ])
    );
    expect(json.error.fields).toHaveLength(8);
  });

  it('answers 400 when the body is not JSON', async () => {
    const res = await POST(post('{'));
    const json = await res.json();
    expect(res.status).toBe(400);
    expect(json.error.fields).toEqual(['body']);
  });

  it('answers 403 when the key lacks leads:write', async () => {
    mocks.requireApiKey.mockRejectedValue(
      forbidden("This API key is missing the 'leads:write' scope")
    );

    const res = await POST(post(validBody()));
    const json = await res.json();

    expect(mocks.requireApiKey).toHaveBeenCalledWith(
      expect.any(Request),
      'leads:write'
    );
    expect(res.status).toBe(403);
    expect(json.error.code).toBe('forbidden');
    expect(memory.tables.contacts).toEqual([]);
  });

  it('allocates another code when the first one collides in the account', async () => {
    memory.tables.lead_simulations.push({
      id: 'sim-old',
      account_id: 'acc-1',
      code: 'FD-7K2Q',
    });
    const spy = vi
      .spyOn(simulationCode, 'simulationCode')
      .mockReturnValueOnce('FD-7K2Q')
      .mockReturnValueOnce('FD-8M3R');

    const res = await POST(post(validBody()));
    const json = await res.json();
    spy.mockRestore();

    expect(res.status).toBe(201);
    expect(json.data.code).toBe('FD-8M3R');
    expect(memory.attempts).toEqual(['FD-7K2Q', 'FD-8M3R']);
    expect(memory.tables.deals).toHaveLength(1);
    expect(memory.tables.lead_simulations).toHaveLength(2);
  });

  it('keeps a code that another account already uses', async () => {
    memory.tables.lead_simulations.push({
      id: 'sim-other',
      account_id: 'acc-2',
      code: 'FD-7K2Q',
    });
    const spy = vi
      .spyOn(simulationCode, 'simulationCode')
      .mockReturnValue('FD-7K2Q');

    const res = await POST(post(validBody()));
    const json = await res.json();
    spy.mockRestore();

    expect(res.status).toBe(201);
    expect(json.data.code).toBe('FD-7K2Q');
    expect(
      memory.tables.lead_simulations.filter((row) => row.code === 'FD-7K2Q')
    ).toHaveLength(2);
  });

  it('drops installments unless the expense is parcelado', async () => {
    const body = validBody();
    body.expenses[0].installments = 6;

    const res = await POST(post(body));
    expect(res.status).toBe(201);
    const mensal = memory.tables.lead_simulation_expenses.find(
      (row) => row.position === 0
    );
    expect(mensal?.installments).toBeNull();
  });
});
