import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import messages from '@app-messages';
import es from '../../../../../messages/es.json';
import ko from '../../../../../messages/ko.json';
import pt from '../../../../../messages/pt.json';

type Row = Record<string, unknown>;

const harness = vi.hoisted(() => {
  const tables: Record<string, Row[]> = {};

  function supabase() {
    return {
      from(table: string) {
        const filters: { kind: 'eq' | 'in'; col: string; value: unknown }[] =
          [];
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
          then(resolve: (value: { data: Row[]; error: null }) => unknown) {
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
    };
  }

  return { tables, supabase };
});

vi.mock('@/lib/auth/account', () => ({
  getCurrentAccount: async () => ({
    supabase: harness.supabase(),
    accountId: 'account-a',
    userId: 'user-1',
    role: 'viewer',
    account: { id: 'account-a', name: 'Fidor' },
  }),
}));

import LeadCodePage from './page';

function simulationRow(overrides: Row = {}): Row {
  return {
    id: 'sim-1',
    account_id: 'account-a',
    contact_id: 'contact-2',
    code: 'FD-7K2Q',
    submitted_at: '2026-06-15T12:00:00.000Z',
    contact_name: 'Ana Lima',
    company: 'Lima Ltda',
    email: 'ana@lima.test',
    phone: '11987654321',
    utm_source: 'google',
    utm_medium: null,
    utm_campaign: null,
    utm_term: null,
    utm_content: null,
    referrer: null,
    landing_path: '/simulacao',
    ...overrides,
  };
}

async function renderPage(
  code: string,
  locale = 'en',
  dictionary: typeof messages | typeof pt = messages
) {
  const page = await LeadCodePage({ params: Promise.resolve({ code }) });
  return renderToStaticMarkup(
    <NextIntlClientProvider
      locale={locale}
      messages={dictionary}
      timeZone="UTC"
    >
      {page}
    </NextIntlClientProvider>
  );
}

describe('/leads/[code]', () => {
  beforeEach(() => {
    harness.tables.lead_simulations = [
      simulationRow(),
      simulationRow({
        id: 'sim-9',
        account_id: 'account-b',
        contact_id: 'contact-9',
        code: 'FD-9ZZZ',
        contact_name: 'Segredo',
        company: 'Outra',
        email: 'segredo@test',
        phone: '11000000000',
        utm_source: null,
        landing_path: null,
      }),
    ];
    harness.tables.lead_simulation_expenses = [
      {
        simulation_id: 'sim-1',
        position: 1,
        category: 'Frota',
        supplier: 'Porto',
        renewal: 'Não sei',
        periodicity: 'Mensal',
        value_cents: 80000,
        installments: null,
      },
      {
        simulation_id: 'sim-1',
        position: 0,
        category: 'Plano de saúde',
        supplier: 'Unimed',
        renewal: 'Em até 1 mês',
        periodicity: 'Parcelado',
        value_cents: 150050,
        installments: 6,
      },
      {
        simulation_id: 'sim-9',
        position: 0,
        category: 'Secreto',
        supplier: 'Oculto',
        renewal: 'Não sei',
        periodicity: 'Mensal',
        value_cents: 100,
        installments: null,
      },
    ];
  });

  it('shows the whole simulation for a lowercase code with surrounding spaces', async () => {
    const html = await renderPage('  fd-7k2q  ');

    expect(html).toContain('href="/simulations"');
    expect(html).toContain('Back to simulations');
    expect(html).toContain('FD-7K2Q');
    expect(html).toContain('Jun 15, 2026');
    expect(html).toContain('12:00');
    expect(html).toContain('Type');
    expect(html).toContain('Unimed');
    expect(html).toContain('R$1,500.50');
    expect(html).toContain('Parcelado');
    expect(html).toMatch(/Parcelado<\/td><td[^>]*>6<\/td>/);
    expect(html.indexOf('Unimed')).toBeLessThan(html.indexOf('Porto'));
    expect(html).toContain('Total');
    expect(html).toContain('R$2,300.50');
    expect(html).toContain('As the lead typed it');
    expect(html).toContain('Ana Lima');
    expect(html).toContain('Lima Ltda');
    expect(html).toContain('ana@lima.test');
    expect(html).toContain('11987654321');
    expect(html).toContain('Origin');
    expect(html).toContain('google');
    expect(html).toContain('/simulacao');
    expect(html).toContain('href="/contacts?contact=contact-2"');
    expect(html).toContain('View contact');
    expect(html).not.toMatch(/<(input|textarea|select)\b/);
    expect(html).not.toContain('Segredo');
    expect(html).not.toContain('contact-9');
  });

  it('labels the page in Portuguese, Spanish and Korean', async () => {
    expect(await renderPage('FD-7K2Q', 'pt', pt)).toContain('Ver contato');
    expect(await renderPage('FD-7K2Q', 'pt', pt)).toContain(
      'Voltar às simulações'
    );
    expect(await renderPage('FD-7K2Q', 'pt', pt)).toContain('R$\u00a02.300,50');
    expect(await renderPage('FD-7K2Q', 'es', es)).toContain('Ver el contacto');
    expect(await renderPage('FD-7K2Q', 'es', es)).toContain(
      'Volver a las simulaciones'
    );
    expect(await renderPage('FD-7K2Q', 'ko', ko)).toContain('연락처 보기');
    expect(await renderPage('FD-7K2Q', 'ko', ko)).toContain(
      '시뮬레이션 목록으로'
    );
  });

  it('shows the missing-code screen for an unknown code or another account', async () => {
    const missing = await renderPage('FD-NONE');
    const foreign = await renderPage('FD-9ZZZ');

    expect(missing).toContain('No simulation found for FD-NONE.');
    expect(foreign).toContain('No simulation found for FD-9ZZZ.');
    expect(foreign).not.toContain('Segredo');
    expect(foreign).not.toContain('Oculto');
    expect(foreign).not.toContain('contact-9');
    expect(foreign).not.toContain('/contacts?contact=');
    expect(missing).not.toContain('/contacts?contact=');
  });
});
