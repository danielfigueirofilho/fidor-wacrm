-- One simulation and its expenses are a single write. The function
-- runs in the caller's transaction: if the expense insert fails, the
-- simulation insert rolls back with it, so a partial request is not
-- left behind.

CREATE OR REPLACE FUNCTION public.insert_lead_simulation(
  p_account_id UUID,
  p_contact_id UUID,
  p_deal_id UUID,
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
  v_id UUID;
BEGIN
  INSERT INTO lead_simulations (
    account_id, contact_id, deal_id, code, contact_name, company, email,
    phone, utm_source, utm_medium, utm_campaign, utm_term, utm_content,
    referrer, landing_path, submitted_at
  ) VALUES (
    p_account_id, p_contact_id, p_deal_id, p_code, p_contact_name, p_company,
    p_email, p_phone, p_utm_source, p_utm_medium, p_utm_campaign, p_utm_term,
    p_utm_content, p_referrer, p_landing_path, p_submitted_at
  )
  RETURNING id INTO v_id;

  INSERT INTO lead_simulation_expenses (
    simulation_id, position, category, supplier, renewal, periodicity,
    value_cents, installments
  )
  SELECT
    v_id,
    (item->>'position')::integer,
    item->>'category',
    item->>'supplier',
    item->>'renewal',
    item->>'periodicity',
    (item->>'value_cents')::integer,
    (item->>'installments')::integer
  FROM jsonb_array_elements(p_expenses) AS item;

  RETURN jsonb_build_object('id', v_id, 'code', p_code);
END;
$$;

ALTER FUNCTION public.insert_lead_simulation(
  UUID, UUID, UUID, TEXT, TEXT, TEXT, TEXT, TEXT,
  TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TIMESTAMPTZ, JSONB
) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.insert_lead_simulation(
  UUID, UUID, UUID, TEXT, TEXT, TEXT, TEXT, TEXT,
  TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TIMESTAMPTZ, JSONB
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.insert_lead_simulation(
  UUID, UUID, UUID, TEXT, TEXT, TEXT, TEXT, TEXT,
  TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TIMESTAMPTZ, JSONB
) TO service_role;
