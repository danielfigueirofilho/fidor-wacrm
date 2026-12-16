import { describe, expect, it, vi } from 'vitest';
import { type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import messages from '@app-messages';

vi.mock('@base-ui/react/dialog', async () => {
  const React = await import('react');
  function Backdrop({
    forceRender,
    className,
  }: {
    forceRender?: boolean;
    className?: string;
  }) {
    return React.createElement('div', {
      'data-slot': 'dialog-overlay',
      'data-force-render': forceRender ? 'true' : 'false',
      className,
    });
  }
  function Popup({
    children,
    className,
  }: {
    children?: React.ReactNode;
    className?: string;
  }) {
    return React.createElement(
      'div',
      { 'data-slot': 'dialog-content', className },
      children
    );
  }
  function Pass({ children }: { children?: React.ReactNode }) {
    return React.createElement(React.Fragment, null, children);
  }
  function Close({ children }: { children?: React.ReactNode }) {
    return React.createElement('button', { type: 'button' }, children);
  }
  return {
    Dialog: {
      Root: Pass,
      Trigger: Close,
      Portal: Pass,
      Backdrop,
      Popup,
      Close,
      Title: Pass,
      Description: Pass,
    },
  };
});

import { DialogContent } from './dialog';
import { SimulationCard } from '../leads/contact-simulations-panel';
import type { ContactSimulation } from '@/lib/leads/contact-simulations';

function simulation(): ContactSimulation {
  return {
    id: 'sim-1',
    code: 'FD-7K2Q',
    submittedAt: '2026-06-15T12:00:00.000Z',
    contactName: 'Ana Lima',
    company: 'Lima Ltda',
    email: 'ana@lima.test',
    phone: '11987654321',
    expenses: [],
    origin: {
      utmSource: null,
      utmMedium: null,
      utmCampaign: null,
      utmTerm: null,
      utmContent: null,
      referrer: null,
      landingPath: null,
    },
  };
}

function render(node: ReactNode) {
  return renderToStaticMarkup(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      {node}
    </NextIntlClientProvider>
  );
}

describe('nested simulation dialog', () => {
  it('keeps its own backdrop when opened inside the contact drawer', () => {
    const html = render(
      <ul>
        <SimulationCard simulation={simulation()} />
      </ul>
    );

    expect(html).toContain('data-force-render="true"');
    expect(html).toContain('max-sm:overflow-x-hidden!');
    expect(render(<DialogContent>plain</DialogContent>)).toContain(
      'data-force-render="false"'
    );
  });
});
