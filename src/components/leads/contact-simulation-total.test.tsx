import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import messages from '@app-messages';
import es from '../../../messages/es.json';
import ko from '../../../messages/ko.json';
import pt from '../../../messages/pt.json';

import {
  ContactSimulationColumnHeader,
  ContactSimulationTotal,
} from './contact-simulation-total';

function render(
  node: ReactNode,
  locale = 'en',
  dictionary: typeof messages | typeof pt = messages
) {
  return renderToStaticMarkup(
    <NextIntlClientProvider
      locale={locale}
      messages={dictionary}
      timeZone="UTC"
    >
      {node}
    </NextIntlClientProvider>
  );
}

describe('ContactSimulationTotal', () => {
  it('links the latest total in reais to that simulation', () => {
    const html = render(
      <ContactSimulationTotal
        simulation={{ code: 'FD-NEW2', totalCents: 2_000_000 }}
      />
    );

    expect(html).toContain('href="/leads/FD-NEW2"');
    expect(html).toContain('Annual total');
    expect(html).toContain('R$20,000.00');
    expect(html).not.toContain('—');
  });

  it('shows a dash when the contact has no simulation', () => {
    const html = render(<ContactSimulationTotal simulation={null} />);

    expect(html).toContain('—');
    expect(html).not.toContain('/leads/');
  });

  it('names the column in each locale', () => {
    expect(render(<ContactSimulationColumnHeader />)).toContain('Simulation');
    expect(render(<ContactSimulationColumnHeader />, 'pt', pt)).toContain(
      'Simulação'
    );
    expect(render(<ContactSimulationColumnHeader />, 'es', es)).toContain(
      'Simulación'
    );
    expect(render(<ContactSimulationColumnHeader />, 'ko', ko)).toContain(
      '시뮬레이션'
    );
  });

  it('formats the total in the contact list locale', () => {
    const html = render(
      <ContactSimulationTotal
        simulation={{ code: 'FD-NEW2', totalCents: 2_000_000 }}
      />,
      'pt',
      pt
    );

    expect(html).toContain('Total anual');
    expect(html).toContain('R$\u00a020.000,00');
  });
});
