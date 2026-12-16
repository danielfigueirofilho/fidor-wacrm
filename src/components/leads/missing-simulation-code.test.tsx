import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import messages from '@app-messages';
import pt from '../../../messages/pt.json';

import { MissingSimulationCode } from './missing-simulation-code';

function render(locale: 'en' | 'pt') {
  const dictionary = locale === 'pt' ? pt : messages;
  return renderToStaticMarkup(
    <NextIntlClientProvider
      locale={locale}
      messages={dictionary}
      timeZone="UTC"
    >
      <MissingSimulationCode code="FD-NONE" />
    </NextIntlClientProvider>
  );
}

describe('MissingSimulationCode', () => {
  it('tells the team the code does not exist and does not open a contact', () => {
    const html = render('en');
    expect(html).toContain('No simulation found for FD-NONE.');
    expect(html).not.toContain('/contacts?contact=');

    expect(render('pt')).toContain('Nenhuma simulação com o código FD-NONE.');
  });
});
