import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import messages from '@app-messages';
import es from '../../../messages/es.json';
import ko from '../../../messages/ko.json';
import pt from '../../../messages/pt.json';

import { INITIAL_SIMULATION_LIST } from '@/lib/leads/simulation-list';
import { SimulationList } from './simulation-list-page';

const row = {
  id: 's1',
  contactId: 'contact-1',
  code: 'FD-AAAA',
  submittedAt: '2026-06-15T15:30:00.000Z',
  contactName: 'José da Silva',
  company: 'Ácme Ltda',
  totalCents: 2000000,
  expenseCount: 2,
  originLabel: 'Verão · Google',
};

function render(overrides: Partial<Parameters<typeof SimulationList>[0]> = {}) {
  return renderToStaticMarkup(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      <SimulationList
        rows={[row]}
        totalCount={1}
        controls={INITIAL_SIMULATION_LIST}
        loading={false}
        loadFailed={false}
        onControls={() => {}}
        onOpen={() => {}}
        {...overrides}
      />
    </NextIntlClientProvider>
  );
}

describe('SimulationList', () => {
  it('lists the simulation with a BRL total, contact link and links to the simulation page', () => {
    const html = render();

    expect(html).toContain('Simulations');
    expect(html).toContain('Code');
    expect(html).toContain('Submitted');
    expect(html).toContain('Contact');
    expect(html).toContain('Company');
    expect(html).toContain('Annual total');
    expect(html).toContain('Expenses');
    expect(html).toContain('Origin');
    expect(html).toContain('FD-AAAA');
    expect(html).toContain('José da Silva');
    expect(html).toContain('Ácme Ltda');
    expect(html).toContain('Verão · Google');
    expect(html).toContain('R$20,000.00');
    expect(html).toContain('>2<');
    expect(html).toContain('dateTime="2026-06-15T15:30:00.000Z"');
    expect(html).toContain('2026');
    expect(html).toContain('3:30');
    expect(html).toContain('href="/leads/FD-AAAA"');
    expect(html).toContain('data-href="/leads/FD-AAAA"');
    expect(html).toContain('href="/contacts?contact=contact-1"');
    expect(html).not.toContain('Add');
    expect(html).not.toContain('Delete');
    expect(html).not.toContain('Import');
    expect(html).not.toContain('Edit');
  });

  it('shows the empty state only when the account has no simulations', () => {
    const empty = render({ rows: [], totalCount: 0 });
    expect(empty).toContain('No simulations yet');
    expect(empty).not.toContain('No simulations match this search');

    const searching = render({
      rows: [],
      totalCount: 0,
      controls: { ...INITIAL_SIMULATION_LIST, search: 'jose' },
    });
    expect(searching).toContain('No simulations match this search');
    expect(searching).not.toContain('No simulations yet');

    const loading = render({ rows: [], totalCount: 0, loading: true });
    expect(loading).toContain('Loading simulations');
    expect(loading).not.toContain('No simulations yet');
  });

  it('shows 15 Dec in São Paulo when that instant is already 16 Dec in UTC', () => {
    const html = renderToStaticMarkup(
      <NextIntlClientProvider
        locale="en"
        messages={messages}
        timeZone="America/Sao_Paulo"
      >
        <SimulationList
          rows={[{ ...row, submittedAt: '2026-12-16T02:50:00.000Z' }]}
          totalCount={1}
          controls={INITIAL_SIMULATION_LIST}
          loading={false}
          loadFailed={false}
          onControls={() => {}}
          onOpen={() => {}}
        />
      </NextIntlClientProvider>
    );

    expect(html).toContain('Dec 15, 2026');
    expect(html).toContain('11:50 PM');
    expect(html).not.toContain('Dec 16, 2026');
  });

  it('keeps the active sort visible on another page', () => {
    const html = render({
      totalCount: 60,
      controls: {
        ...INITIAL_SIMULATION_LIST,
        sort: 'total_cents',
        ascending: true,
        page: 1,
      },
    });

    expect(html).toContain('aria-sort="ascending"');
    expect(html).toContain('Page 2 of 3');
    expect(html).toContain('Previous page');
    expect(html).toContain('Next page');
  });

  it('says when the list could not be loaded', () => {
    const html = render({ rows: [], totalCount: 0, loadFailed: true });
    expect(html).toContain('Could not load simulations');
    expect(html).not.toContain('No simulations yet');
  });

  it('shows the typed contact and a deleted-contact notice instead of a link', () => {
    const html = render({ rows: [{ ...row, contactId: null }] });

    expect(html).toContain('José da Silva');
    expect(html).toContain('Ácme Ltda');
    expect(html).toContain('FD-AAAA');
    expect(html).toContain('Contact deleted');
    expect(html).toContain('href="/leads/FD-AAAA"');
    expect(html).not.toContain('href="/contacts?contact=');
    expect(html).not.toContain('Open contact');
  });
});

describe('deleted contact notice', () => {
  it('uses the short notice in Portuguese, Spanish and Korean', () => {
    function notice(locale: string, dictionary: typeof pt) {
      return renderToStaticMarkup(
        <NextIntlClientProvider
          locale={locale}
          messages={dictionary}
          timeZone="UTC"
        >
          <SimulationList
            rows={[{ ...row, contactId: null }]}
            totalCount={1}
            controls={INITIAL_SIMULATION_LIST}
            loading={false}
            loadFailed={false}
            onControls={() => {}}
            onOpen={() => {}}
          />
        </NextIntlClientProvider>
      );
    }

    expect(notice('pt', pt)).toContain('Contato apagado');
    expect(notice('es', es)).toContain('Contacto eliminado');
    expect(notice('ko', ko)).toContain('삭제된 연락처');
    expect(notice('pt', pt)).not.toContain('href="/contacts?contact=');
  });
});

describe('simulation list copy', () => {
  it('uses the agreed empty state in Portuguese', () => {
    const pt = JSON.parse(
      readFileSync(join(process.cwd(), 'messages', 'pt.json'), 'utf8')
    ) as { SimulationList: { empty: string; noResults: string } };
    expect(pt.SimulationList.empty).toBe('Nenhuma simulação ainda');
    expect(pt.SimulationList.noResults).toBe('Nenhuma simulação encontrada');
  });
});

describe('simulations menu', () => {
  it('sits with contacts for every role that sees the sidebar', () => {
    const source = readFileSync(
      join(process.cwd(), 'src', 'components', 'layout', 'sidebar.tsx'),
      'utf8'
    );
    const contacts = source.indexOf('href: "/contacts"');
    const simulations = source.indexOf('href: "/simulations"');
    expect(contacts).toBeGreaterThan(-1);
    expect(simulations).toBeGreaterThan(contacts);
    expect(source).not.toContain('navItems.filter');
  });
});
