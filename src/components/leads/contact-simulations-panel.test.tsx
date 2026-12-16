import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import messages from '@app-messages';
import es from '../../../messages/es.json';
import ko from '../../../messages/ko.json';
import pt from '../../../messages/pt.json';

import type { ContactSimulation } from '@/lib/leads/contact-simulations';
import { ContactSimulationsPanel } from './contact-simulations-panel';

function render(
  simulations: readonly ContactSimulation[],
  locale = 'en',
  dictionary: typeof messages | typeof pt = messages
) {
  return renderToStaticMarkup(
    <NextIntlClientProvider
      locale={locale}
      messages={dictionary}
      timeZone="UTC"
    >
      <ContactSimulationsPanel simulations={simulations} />
    </NextIntlClientProvider>
  );
}

function simulation(
  overrides: Partial<ContactSimulation> = {}
): ContactSimulation {
  return {
    id: 'sim-1',
    code: 'FD-7K2Q',
    submittedAt: '2026-06-15T12:00:00.000Z',
    contactName: 'Ana Lima',
    company: 'Lima Ltda',
    email: 'ana@lima.test',
    phone: '11987654321',
    expenses: [],
    ...overrides,
    origin: { ...emptyOrigin(), ...overrides.origin },
  };
}

function emptyOrigin(): ContactSimulation['origin'] {
  return {
    utmSource: null,
    utmMedium: null,
    utmCampaign: null,
    utmTerm: null,
    utmContent: null,
    referrer: null,
    landingPath: null,
  };
}

describe('ContactSimulationsPanel', () => {
  it('hides the panel when the contact has no simulations', () => {
    expect(render([])).toBe('');
  });

  it('lists every simulation, newest first, with its code and date', () => {
    const html = render([
      simulation({
        id: 'new',
        code: 'FD-NEW2',
        submittedAt: '2026-06-15T12:00:00.000Z',
      }),
      simulation({
        id: 'old',
        code: 'FD-OLD1',
        submittedAt: '2026-01-02T12:00:00.000Z',
      }),
    ]);

    expect(html).toContain('Simulations');
    expect(html.indexOf('FD-NEW2')).toBeGreaterThanOrEqual(0);
    expect(html.indexOf('FD-NEW2')).toBeLessThan(html.indexOf('FD-OLD1'));
    expect(html).toContain('Open it at /leads/FD-NEW2');
    expect(html).toContain('Open it at /leads/FD-OLD1');
    expect(html).toContain('Jun 15, 2026');
    expect(html).toContain('Jan 2, 2026');
  });

  it('formats landing amounts in reais even for a USD account, and shows installments only when parcelado', () => {
    const html = render([
      simulation({
        expenses: [
          {
            position: 1,
            category: 'Frota',
            supplier: 'Porto',
            valueCents: 80000,
            periodicity: 'Mensal',
            installments: null,
            renewal: 'Não sei',
          },
          {
            position: 0,
            category: 'Plano de saúde',
            supplier: 'Unimed',
            valueCents: 150050,
            periodicity: 'Parcelado',
            installments: 6,
            renewal: 'Em até 1 mês',
          },
        ],
      }),
    ]);

    expect(html.indexOf('Plano de saúde')).toBeLessThan(html.indexOf('Frota'));
    expect(html).toContain('Unimed');
    expect(html).toContain('Porto');
    expect(html).toContain('Type');
    expect(html).toContain('Supplier');
    expect(html).toContain('Amount');
    expect(html).toContain('Periodicity');
    expect(html).toContain('Installments');
    expect(html).toContain('Renewal');
    expect(html).toContain('R$1,500.50');
    expect(html).toContain('R$800.00');
    expect(html).not.toContain('US$');
    expect(html).toContain('Em até 1 mês');
    expect(html).toContain('Não sei');
    expect(html).toContain('min-w-0');
    expect(html).toContain('min-w-[36rem]');
    expect(html).toContain('overflow-x-auto');
    expect(html).toMatch(/Parcelado<\/td><td[^>]*>6<\/td>/);
    expect(html).toMatch(/Mensal<\/td><td[^>]*>—<\/td>/);
  });

  it('shows the contact as the lead typed it, and the visit origin', () => {
    const html = render([
      simulation({
        origin: {
          utmSource: 'google',
          utmMedium: 'cpc',
          utmCampaign: 'verao',
          utmTerm: 'seguro',
          utmContent: 'banner',
          referrer: 'https://blog.example/post',
          landingPath: '/simulacao',
        },
      }),
      simulation({
        id: 'bare',
        code: 'FD-BARE',
        submittedAt: '2026-01-01T12:00:00.000Z',
      }),
    ]);

    expect(html).toContain('As the lead typed it');
    expect(html).toContain('Ana Lima');
    expect(html).toContain('Lima Ltda');
    expect(html).toContain('ana@lima.test');
    expect(html).toContain('11987654321');
    expect(html).not.toContain('+55');
    expect(html).toContain('Origin');
    expect(html).toContain('Source');
    expect(html).toContain('google');
    expect(html).toContain('Medium');
    expect(html).toContain('cpc');
    expect(html).toContain('Campaign');
    expect(html).toContain('verao');
    expect(html).toContain('Term');
    expect(html).toContain('seguro');
    expect(html).toContain('Content');
    expect(html).toContain('banner');
    expect(html).toContain('Referrer');
    expect(html).toContain('https://blog.example/post');
    expect(html).toContain('Page');
    expect(html).toContain('/simulacao');
    expect(html.match(/Not provided/g)).toHaveLength(1);
  });

  it('labels the panel in Portuguese and still shows reais for a USD account', () => {
    const html = render(
      [
        simulation({
          expenses: [
            {
              position: 0,
              category: 'Plano de saúde',
              supplier: 'Unimed',
              valueCents: 150050,
              periodicity: 'Parcelado',
              installments: 6,
              renewal: 'Em até 1 mês',
            },
          ],
        }),
      ],
      'pt',
      pt
    );
    expect(html).toContain('Simulações');
    expect(html).toContain('Abra pelo endereço /leads/FD-7K2Q');
    expect(html).toContain('Como o lead digitou');
    expect(html).toContain('Tipo');
    expect(html).toContain('Fornecedor');
    expect(html).toContain('Valor');
    expect(html).toContain('Periodicidade');
    expect(html).toContain('Parcelas');
    expect(html).toContain('Renovação');
    expect(html).toContain('Origem');
    expect(html).toContain('Não informada');
    expect(html).toContain('R$\u00a01.500,50');
    expect(html).not.toContain('US$');
  });

  it('lets a viewer read the panel and offers nothing to edit', () => {
    const html = render([
      simulation({
        expenses: [
          {
            position: 0,
            category: 'Frota',
            supplier: 'Porto',
            valueCents: 80000,
            periodicity: 'Mensal',
            installments: null,
            renewal: 'Não sei',
          },
        ],
        origin: {
          utmSource: 'google',
          utmMedium: null,
          utmCampaign: null,
          utmTerm: null,
          utmContent: null,
          referrer: null,
          landingPath: null,
        },
      }),
    ]);

    expect(html).toContain('FD-7K2Q');
    expect(html).toContain('google');
    expect(html).not.toMatch(/<(input|textarea|select|button)\b/);
    expect(html).not.toContain('contenteditable');
  });

  it('says when a simulation in the conversation belongs to another contact', () => {
    const html = render([
      simulation({
        id: 'own',
        code: 'FD-2ABC',
        belongsToAnotherContact: false,
      }),
      simulation({
        id: 'other',
        code: 'FD-7K2Q',
        belongsToAnotherContact: true,
      }),
    ]);
    const own = html.slice(html.indexOf('FD-2ABC'), html.indexOf('FD-7K2Q'));
    const other = html.slice(html.indexOf('FD-7K2Q'));

    expect(own).not.toContain('Belongs to another contact');
    expect(other).toContain('Belongs to another contact');
    expect(
      render([simulation({ belongsToAnotherContact: true })], 'pt', pt)
    ).toContain('Pertence a outro contato');
  });

  it('gives the code address in Spanish and Korean', () => {
    expect(render([simulation()], 'es', es)).toContain(
      'Ábrala en la dirección /leads/FD-7K2Q'
    );
    expect(render([simulation()], 'ko', ko)).toContain(
      '/leads/FD-7K2Q 주소로 여세요'
    );
  });
});
