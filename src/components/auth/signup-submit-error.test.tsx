import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import en from '../../../messages/en.json';
import es from '../../../messages/es.json';
import ko from '../../../messages/ko.json';
import pt from '../../../messages/pt.json';

import { SignupSubmitError } from './signup-submit-error';

const messages = { en, es, ko, pt };

function render(message: string, locale: keyof typeof messages) {
  return renderToStaticMarkup(
    <NextIntlClientProvider
      locale={locale}
      messages={messages[locale]}
      timeZone="UTC"
    >
      <SignupSubmitError message={message} />
    </NextIntlClientProvider>
  );
}

describe('signup refused by the database', () => {
  it.each([
    [
      'pt',
      'Este convite não vale mais. Peça um novo link ao administrador da sua conta.',
    ],
    [
      'en',
      'This invitation is no longer valid. Ask your account administrator for a new link.',
    ],
    [
      'es',
      'Esta invitación ya no vale. Pide un enlace nuevo al administrador de tu cuenta.',
    ],
    [
      'ko',
      '이 초대는 더 이상 유효하지 않습니다. 계정 관리자에게 새 링크를 요청하세요.',
    ],
  ] as const)(
    'shows the %s invitation message instead of the GoTrue text',
    (locale, friendly) => {
      const html = render('Database error saving new user', locale);
      expect(html).toContain(friendly);
      expect(html).not.toContain('Database error saving new user');
    }
  );

  it('leaves any other signup error as the server sent it', () => {
    const html = render('User already registered', 'pt');
    expect(html).toContain('User already registered');
    expect(html).not.toContain('Este convite não vale mais');
  });
});
