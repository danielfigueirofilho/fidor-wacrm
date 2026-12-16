import type { SupabaseClient } from '@supabase/supabase-js';

import {
  addContactTags,
  findOrCreateContact,
  resolveAuditUserId,
} from '@/lib/api/v1/contacts';
import { isUniqueViolation } from '@/lib/contacts/dedupe';
import { simulationCode } from '@/lib/leads/simulation-code';
import {
  parseSimulationPayload,
  type ParsedSimulation,
} from '@/lib/leads/simulation-payload';

const LEAD_TAG = 'lead-site';
const FUNNEL_NAME = 'Leads do site';
const MAX_CODE_ATTEMPTS = 8;

// Spec names. After creation the team owns the stages; the route
// always uses the first stage by position, not by name.
const LEAD_FUNNEL_STAGES = [
  { name: 'Novo', color: '#3b82f6' },
  { name: 'Simulação em cálculo', color: '#eab308' },
  { name: 'Simulação enviada', color: '#f97316' },
  { name: 'Documentos solicitados', color: '#8b5cf6' },
  { name: 'Análise e proposta', color: '#06b6d4' },
  { name: 'Cliente', color: '#22c55e' },
  { name: 'Perdido', color: '#ef4444' },
] as const;

export interface SimulationReceipt {
  code: string;
  simulationId: string;
  contactId: string;
  contactUrl: string;
  isNewContact: boolean;
  dealId: string;
}

interface ReceiveInput {
  accountId: string;
  body: unknown;
  contactUrlFor: (contactId: string) => string;
}

export async function receiveSimulation(
  db: SupabaseClient,
  input: ReceiveInput
): Promise<SimulationReceipt> {
  const parsed = parseSimulationPayload(input.body);
  const auditUserId = await resolveAuditUserId(db, input.accountId);

  const contact = await findOrCreateContact(db, input.accountId, auditUserId, {
    phone: parsed.phoneE164,
    name: parsed.name,
    email: parsed.email,
    company: parsed.company,
  });

  await addContactTags(db, input.accountId, auditUserId, contact.id, [
    LEAD_TAG,
  ]);

  const funnel = await ensureLeadFunnel(db, input.accountId, auditUserId);
  const dealId = await openDeal(db, {
    accountId: input.accountId,
    userId: auditUserId,
    contactId: contact.id,
    pipelineId: funnel.pipelineId,
    stageId: funnel.stageId,
    title: parsed.company,
  });

  const stored = await insertSimulation(db, {
    accountId: input.accountId,
    contactId: contact.id,
    dealId,
    parsed,
  });

  return {
    code: stored.code,
    simulationId: stored.id,
    contactId: contact.id,
    contactUrl: input.contactUrlFor(contact.id),
    isNewContact: contact.created,
    dealId,
  };
}

async function ensureLeadFunnel(
  db: SupabaseClient,
  accountId: string,
  userId: string
): Promise<{ pipelineId: string; stageId: string }> {
  // One transaction holds an account lock, then inserts lead_settings
  // with ON CONFLICT. A second request waits and reuses that funnel.
  const { data: pipelineId, error } = await db.rpc('ensure_lead_funnel', {
    p_account_id: accountId,
    p_user_id: userId,
    p_name: FUNNEL_NAME,
    p_stages: LEAD_FUNNEL_STAGES.map((stage) => ({
      name: stage.name,
      color: stage.color,
    })),
  });
  if (error || typeof pipelineId !== 'string') {
    console.error('[leads] funnel ensure failed', error);
    throw new Error('Failed to create lead funnel');
  }

  const { data: stage, error: stageError } = await db
    .from('pipeline_stages')
    .select('id')
    .eq('pipeline_id', pipelineId)
    .order('position', { ascending: true })
    .limit(1)
    .maybeSingle();
  if (stageError) throw new Error('Lead funnel has no stages');
  if (stage) return { pipelineId, stageId: stage.id as string };

  const first = LEAD_FUNNEL_STAGES[0];
  const { data: created, error: insertError } = await db
    .from('pipeline_stages')
    .insert({
      pipeline_id: pipelineId,
      name: first.name,
      color: first.color,
      position: 0,
    })
    .select('id')
    .single();
  const createdId =
    created && typeof created === 'object'
      ? (created as { id?: string }).id
      : undefined;
  if (insertError || !createdId) throw new Error('Lead funnel has no stages');
  return { pipelineId, stageId: createdId };
}

async function openDeal(
  db: SupabaseClient,
  input: {
    accountId: string;
    userId: string;
    contactId: string;
    pipelineId: string;
    stageId: string;
    title: string;
  }
): Promise<string> {
  // Lock is per account and contact, inside the lead function only.
  // Other funnels keep their own deals, including duplicate open ones.
  const { data: dealId, error } = await db.rpc('open_lead_deal', {
    p_account_id: input.accountId,
    p_user_id: input.userId,
    p_contact_id: input.contactId,
    p_pipeline_id: input.pipelineId,
    p_stage_id: input.stageId,
    p_title: input.title,
  });
  if (error || typeof dealId !== 'string') {
    console.error('[leads] deal insert failed', error);
    throw new Error('Failed to open deal');
  }
  return dealId;
}

async function insertSimulation(
  db: SupabaseClient,
  input: {
    accountId: string;
    contactId: string;
    dealId: string;
    parsed: ParsedSimulation;
  }
): Promise<{ id: string; code: string }> {
  const submittedAt = new Date().toISOString();

  for (let attempt = 0; attempt < MAX_CODE_ATTEMPTS; attempt++) {
    const code = simulationCode();
    const { data, error } = await db.rpc('insert_lead_simulation', {
      p_account_id: input.accountId,
      p_contact_id: input.contactId,
      p_deal_id: input.dealId,
      p_code: code,
      p_contact_name: input.parsed.name,
      p_company: input.parsed.company,
      p_email: input.parsed.email,
      p_phone: input.parsed.phone,
      p_utm_source: input.parsed.utmSource,
      p_utm_medium: input.parsed.utmMedium,
      p_utm_campaign: input.parsed.utmCampaign,
      p_utm_term: input.parsed.utmTerm,
      p_utm_content: input.parsed.utmContent,
      p_referrer: input.parsed.referrer,
      p_landing_path: input.parsed.landingPath,
      p_submitted_at: submittedAt,
      p_expenses: input.parsed.expenses.map((expense, position) => ({
        position,
        category: expense.category,
        supplier: expense.supplier,
        renewal: expense.renewal,
        periodicity: expense.periodicity,
        value_cents: expense.valueCents,
        installments: expense.installments,
      })),
    });

    if (isUniqueViolation(error)) continue;
    if (error || !data || typeof data !== 'object') {
      console.error('[leads] simulation insert failed', error);
      throw new Error('Failed to store simulation');
    }

    const stored = data as { id?: string; code?: string };
    if (!stored.id || !stored.code) {
      throw new Error('Failed to store simulation');
    }
    return { id: stored.id, code: stored.code };
  }

  throw new Error('Failed to allocate simulation code');
}
