'use client';

import { useEffect, useState } from 'react';

import { ContactSimulationsPanel } from '@/components/leads/contact-simulations-panel';
import { createClient } from '@/lib/supabase/client';
import {
  loadConversationSimulations,
  type ContactSimulation,
} from '@/lib/leads/contact-simulations';

export function ConversationSimulations({
  accountId,
  contactId,
  conversationId,
}: {
  accountId: string | null;
  contactId: string;
  conversationId: string | null;
}) {
  const [loaded, setLoaded] = useState<{
    key: string;
    simulations: readonly ContactSimulation[];
  } | null>(null);
  const key = `${accountId ?? ''}:${contactId}:${conversationId ?? ''}`;

  useEffect(() => {
    if (!accountId) return;
    let cancelled = false;
    const db = createClient();
    const messageTexts = conversationId
      ? db
          .from('messages')
          .select('content_text')
          .eq('conversation_id', conversationId)
          .then(({ data }) =>
            ((data ?? []) as { content_text: string | null }[])
              .map((row) => row.content_text)
              .filter((text): text is string => Boolean(text))
          )
      : Promise.resolve([] as string[]);

    messageTexts
      .then((texts) =>
        loadConversationSimulations(db, {
          accountId,
          contactId,
          messageTexts: texts,
        })
      )
      .then((simulations) => {
        if (!cancelled) setLoaded({ key, simulations });
      });

    return () => {
      cancelled = true;
    };
  }, [accountId, contactId, conversationId, key]);

  const simulations = loaded?.key === key ? loaded.simulations : null;
  if (!simulations || simulations.length === 0) return null;
  return <ContactSimulationsPanel simulations={simulations} />;
}
