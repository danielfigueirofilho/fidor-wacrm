import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import pt from '../../../messages/pt.json';

vi.mock('next/navigation', () => ({
  usePathname: () => '/leads/FD-9RFW',
}));

vi.mock('@/hooks/use-auth', () => ({
  useAuth: () => ({ profile: null, signOut: () => undefined }),
}));

vi.mock('@/hooks/use-theme', () => ({
  useTheme: () => ({ mode: 'light', toggleMode: () => undefined }),
}));

import { Header } from './header';

describe('Header title', () => {
  it('names /leads as the simulation, not the dashboard', () => {
    const html = renderToStaticMarkup(
      <NextIntlClientProvider locale="pt" messages={pt} timeZone="UTC">
        <Header />
      </NextIntlClientProvider>
    );

    expect(html).toContain('Simulação');
    expect(html).not.toContain('Painel');
  });
});
