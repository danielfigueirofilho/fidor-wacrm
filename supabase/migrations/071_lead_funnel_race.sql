-- Simultaneous simulations for one new phone must not open several
-- deals, and the first simulations of an account must not leave two
-- "Leads do site" funnels behind.
--
-- deals and pipelines stay as the original wacrm schema left them.
-- There is no unique index on open deals: the shared local database
-- already has duplicate open deals, and other funnels are allowed to
-- have more than one. The one-open-deal rule is enforced only on the
-- path that receives a simulation, by a transaction lock.

CREATE OR REPLACE FUNCTION public.ensure_lead_funnel(
  p_account_id UUID,
  p_user_id UUID,
  p_name TEXT,
  p_stages JSONB
) RETURNS UUID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_pipeline UUID;
  v_created UUID;
BEGIN
  PERFORM pg_advisory_xact_lock(
    hashtext('fidor.lead-funnel'),
    hashtext(p_account_id::text)
  );

  SELECT pipeline_id INTO v_pipeline
  FROM lead_settings
  WHERE account_id = p_account_id;
  IF v_pipeline IS NOT NULL THEN
    RETURN v_pipeline;
  END IF;

  INSERT INTO pipelines (user_id, account_id, name)
  VALUES (p_user_id, p_account_id, p_name)
  RETURNING id INTO v_created;

  INSERT INTO pipeline_stages (pipeline_id, name, color, position)
  SELECT
    v_created,
    stage->>'name',
    stage->>'color',
    (ordinality - 1)::INTEGER
  FROM jsonb_array_elements(p_stages) WITH ORDINALITY AS listed(stage, ordinality);

  INSERT INTO lead_settings (account_id, pipeline_id)
  VALUES (p_account_id, v_created)
  ON CONFLICT (account_id) DO NOTHING;

  SELECT pipeline_id INTO v_pipeline
  FROM lead_settings
  WHERE account_id = p_account_id;

  IF v_pipeline IS DISTINCT FROM v_created THEN
    DELETE FROM pipelines WHERE id = v_created;
  END IF;

  RETURN v_pipeline;
END;
$$;

CREATE OR REPLACE FUNCTION public.open_lead_deal(
  p_account_id UUID,
  p_user_id UUID,
  p_contact_id UUID,
  p_pipeline_id UUID,
  p_stage_id UUID,
  p_title TEXT
) RETURNS UUID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_deal UUID;
  v_currency TEXT;
BEGIN
  PERFORM pg_advisory_xact_lock(
    hashtext('fidor.lead-deal'),
    hashtext(p_account_id::text || ':' || p_contact_id::text)
  );

  SELECT id INTO v_deal
  FROM deals
  WHERE account_id = p_account_id
    AND contact_id = p_contact_id
    AND pipeline_id = p_pipeline_id
    AND status = 'open'
  ORDER BY created_at DESC
  LIMIT 1;
  IF v_deal IS NOT NULL THEN
    RETURN v_deal;
  END IF;

  SELECT COALESCE(NULLIF(btrim(default_currency), ''), 'USD')
  INTO v_currency
  FROM accounts
  WHERE id = p_account_id;

  INSERT INTO deals (
    account_id, user_id, pipeline_id, stage_id, contact_id,
    title, value, currency, status
  ) VALUES (
    p_account_id, p_user_id, p_pipeline_id, p_stage_id, p_contact_id,
    p_title, 0, COALESCE(v_currency, 'USD'), 'open'
  )
  RETURNING id INTO v_deal;

  RETURN v_deal;
END;
$$;

ALTER FUNCTION public.ensure_lead_funnel(UUID, UUID, TEXT, JSONB) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.ensure_lead_funnel(UUID, UUID, TEXT, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ensure_lead_funnel(UUID, UUID, TEXT, JSONB) TO service_role;

ALTER FUNCTION public.open_lead_deal(UUID, UUID, UUID, UUID, UUID, TEXT) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.open_lead_deal(UUID, UUID, UUID, UUID, UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.open_lead_deal(UUID, UUID, UUID, UUID, UUID, TEXT) TO service_role;
