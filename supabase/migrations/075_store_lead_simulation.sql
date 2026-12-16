-- ============================================================
-- 075_store_lead_simulation.sql — card and simulation, one transaction
--
-- receiveSimulation used to call open_lead_deal and then
-- insert_lead_simulation as two RPCs. Each RPC commits on its own, so a
-- failed simulation (integer overflow, a code that never gets unique,
-- any other database error) left a R$ 0 card in "Leads do site" → "Novo".
--
-- This function calls both in the same transaction and does not catch
-- their errors. If the simulation insert does not commit, Postgres rolls
-- back the card this call just opened and any value or notes it was
-- about to write on a card that was already open. The contact and the
-- "Lead do site" tag stay outside, written before this call, as before.
--
-- The lock, the single open card, the annual BRL value and the appended
-- "Simulação FD-XXXX" notes stay the ones from 071 and 074: this function
-- does not reimplement them.
-- ============================================================

CREATE OR REPLACE FUNCTION public.store_lead_simulation(
  p_account_id UUID,
  p_user_id UUID,
  p_contact_id UUID,
  p_pipeline_id UUID,
  p_stage_id UUID,
  p_title TEXT,
  p_code TEXT,
  p_contact_name TEXT,
  p_company TEXT,
  p_email TEXT,
  p_phone TEXT,
  p_utm_source TEXT,
  p_utm_medium TEXT,
  p_utm_campaign TEXT,
  p_utm_term TEXT,
  p_utm_content TEXT,
  p_referrer TEXT,
  p_landing_path TEXT,
  p_submitted_at TIMESTAMPTZ,
  p_expenses JSONB
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_deal UUID;
  v_stored JSONB;
BEGIN
  v_deal := public.open_lead_deal(
    p_account_id,
    p_user_id,
    p_contact_id,
    p_pipeline_id,
    p_stage_id,
    p_title
  );

  v_stored := public.insert_lead_simulation(
    p_account_id,
    p_contact_id,
    v_deal,
    p_code,
    p_contact_name,
    p_company,
    p_email,
    p_phone,
    p_utm_source,
    p_utm_medium,
    p_utm_campaign,
    p_utm_term,
    p_utm_content,
    p_referrer,
    p_landing_path,
    p_submitted_at,
    p_expenses
  );

  RETURN v_stored || jsonb_build_object('deal_id', v_deal);
END;
$$;

ALTER FUNCTION public.store_lead_simulation(
  UUID, UUID, UUID, UUID, UUID,
  TEXT, TEXT, TEXT, TEXT, TEXT, TEXT,
  TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT,
  TIMESTAMPTZ, JSONB
) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.store_lead_simulation(
  UUID, UUID, UUID, UUID, UUID,
  TEXT, TEXT, TEXT, TEXT, TEXT, TEXT,
  TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT,
  TIMESTAMPTZ, JSONB
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.store_lead_simulation(
  UUID, UUID, UUID, UUID, UUID,
  TEXT, TEXT, TEXT, TEXT, TEXT, TEXT,
  TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT,
  TIMESTAMPTZ, JSONB
) TO service_role;
