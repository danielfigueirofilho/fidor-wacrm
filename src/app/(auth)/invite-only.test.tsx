import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import en from '../../../messages/en.json';
import es from '../../../messages/es.json';
import ko from '../../../messages/ko.json';
import pt from '../../../messages/pt.json';

const query = vi.hoisted(() => ({ value: '' }));

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(query.value),
}));

vi.mock('next/image', () => ({
  default: () => null,
}));

vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    auth: {
      signInWithPassword: async () => ({ error: null }),
      signUp: async () => ({ error: null }),
    },
  }),
}));

import { SignupBlocked, signupView } from '@/components/auth/signup-blocked';
import LoginPage from './login/page';
import SignupPage from './signup/page';

const messages = { en, es, ko, pt };

function render(node: React.ReactNode, locale: keyof typeof messages) {
  return renderToStaticMarkup(
    <NextIntlClientProvider
      locale={locale}
      messages={messages[locale]}
      timeZone="UTC"
    >
      {node}
    </NextIntlClientProvider>
  );
}

describe('signup without an invitation', () => {
  it('shows the invite-only notice and a link to sign in, without the form', () => {
    query.value = '';
    const html = render(<SignupPage />, 'pt');

    expect(html).toContain(
      'O cadastro é só por convite. Peça um link ao administrador da sua conta.'
    );
    expect(html).toContain('href="/login"');
    expect(html).not.toContain('type="password"');
  });

  it.each([
    [
      'en',
      'Sign-up is by invitation only. Ask your account administrator for a link.',
    ],
    [
      'es',
      'El registro es solo por invitación. Pide un enlace al administrador de tu cuenta.',
    ],
    [
      'ko',
      '가입은 초대로만 할 수 있습니다. 계정 관리자에게 링크를 요청하세요.',
    ],
  ] as const)('shows the %s notice', (locale, notice) => {
    query.value = '';
    const html = render(<SignupPage />, locale);
    expect(html).toContain(notice);
    expect(html).not.toContain('type="password"');
  });
});

describe('login create-account link', () => {
  it('stays hidden when the url has no invite', () => {
    query.value = '';
    expect(render(<LoginPage />, 'pt')).not.toContain('Criar conta');
    expect(render(<LoginPage />, 'pt')).not.toContain('href="/signup"');
    expect(render(<LoginPage />, 'en')).not.toContain('Create account');
    expect(render(<LoginPage />, 'es')).not.toContain('Crear cuenta');
    expect(render(<LoginPage />, 'ko')).not.toContain('계정 만들기');
  });

  it('stays when the url carries an invite', () => {
    query.value = 'invite=abc';
    const html = render(<LoginPage />, 'en');
    expect(html).toContain('Create account');
    expect(html).toContain('href="/signup?invite=abc"');
  });
});

describe('signup with an invitation in the url', () => {
  it('does not open the form until the invite is checked', () => {
    query.value = 'invite=abc';
    const html = render(<SignupPage />, 'pt');
    expect(html).toContain('Verificando convite');
    expect(html).not.toContain('type="password"');
    expect(html).not.toContain('O cadastro é só por convite');
  });

  it('shows the existing not-found and used errors', () => {
    const missing = render(
      <SignupBlocked
        inviteToken="missing"
        peek={{ ok: false, reason: 'not_found' }}
      />,
      'pt'
    );
    expect(missing).toContain('Convite não encontrado');
    expect(missing).toContain('Este link não corresponde a um convite válido.');
    expect(missing).not.toContain('type="password"');

    const used = render(
      <SignupBlocked inviteToken="used" peek={{ ok: false, reason: 'used' }} />,
      'pt'
    );
    expect(used).toContain('Convite já utilizado');
    expect(used).not.toContain('type="password"');
  });

  it('shows the existing expired error', () => {
    const html = render(
      <SignupBlocked
        inviteToken="old"
        peek={{ ok: false, reason: 'expired' }}
      />,
      'en'
    );
    expect(html).toContain('Invite expired');
    expect(html).toContain('This invitation has expired.');
    expect(html).not.toContain('type="password"');
  });

  it('keeps the form only after a valid peek', () => {
    expect(signupView(null, null)).toBe('notice');
    expect(signupView('tok', null)).toBe('verifying');
    expect(signupView('tok', { ok: false, reason: 'expired' })).toBe('error');
    expect(
      signupView('tok', {
        ok: true,
        account_name: 'Fidor',
        role: 'agent',
        expires_at: '2026-12-31T00:00:00.000Z',
      })
    ).toBe('form');
  });
});
