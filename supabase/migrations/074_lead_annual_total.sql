-- ============================================================
-- 074_lead_annual_total.sql — annual total on the card and the lists
--
-- One function prices an expense: Mensal × 12, Anual × 1,
-- Parcelado = installment × count. The summaries view and the lead
-- card both call it, so the simulations page, the contact column and
-- the deal value cannot drift apart.
--
-- The card stays the one open deal in this funnel (the lock from 071).
-- A later simulation replaces the value with the new annual total, in
-- BRL, and appends "Simulação FD-XXXX" under the notes already there.
-- ============================================================

CREATE OR REPLACE FUNCTION public.lead_expense_annual_cents(
  p_periodicity TEXT,
  p_value_cents INTEGER,
  p_installments INTEGER
) RETURNS BIGINT
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
SET search_path = public
AS $$
  SELECT CASE p_periodicity
    WHEN 'Mensal' THEN COALESCE(p_value_cents, 0)::bigint * 12
    WHEN 'Anual' THEN COALESCE(p_value_cents, 0)::bigint
    WHEN 'Parcelado' THEN COALESCE(p_value_cents, 0)::bigint * COALESCE(p_installments, 0)
    ELSE COALESCE(p_value_cents, 0)::bigint
  END
$$;

ALTER FUNCTION public.lead_expense_annual_cents(TEXT, INTEGER, INTEGER) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.lead_expense_annual_cents(TEXT, INTEGER, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lead_expense_annual_cents(TEXT, INTEGER, INTEGER) TO authenticated, service_role;

CREATE OR REPLACE VIEW public.lead_simulation_summaries
WITH (security_invoker = true) AS
SELECT
  summed.id,
  summed.account_id,
  summed.contact_id,
  summed.code,
  summed.submitted_at,
  summed.contact_name,
  summed.company,
  summed.total_cents,
  summed.expense_count,
  summed.origin_label,
  translate(
    lower(
      translate(
        concat_ws(' ', summed.code, summed.contact_name, summed.company),
        'ÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ',
        'AAAAAEEEEIIIIOOOOOUUUUCN'
      )
    ),
    'áàâãäéèêëíìîïóòôõöúùûüçñ',
    'aaaaaeeeeiiiiooooouuuucn'
  ) AS search_text,
  translate(
    lower(
      translate(
        concat_ws(
          ' ',
          summed.utm_source,
          summed.utm_medium,
          summed.utm_campaign,
          summed.utm_term,
          summed.utm_content,
          summed.referrer
        ),
        'ÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ',
        'AAAAAEEEEIIIIOOOOOUUUUCN'
      )
    ),
    'áàâãäéèêëíìîïóòôõöúùûüçñ',
    'aaaaaeeeeiiiiooooouuuucn'
  ) AS origin_search
FROM (
  SELECT
    s.id,
    s.account_id,
    s.contact_id,
    s.code,
    s.submitted_at,
    s.contact_name,
    s.company,
    s.utm_source,
    s.utm_medium,
    s.utm_campaign,
    s.utm_term,
    s.utm_content,
    s.referrer,
    COALESCE(SUM(
      public.lead_expense_annual_cents(e.periodicity, e.value_cents, e.installments)
    ), 0)::bigint AS total_cents,
    COUNT(e.id)::integer AS expense_count,
    CASE
      WHEN concat_ws(
        '',
        NULLIF(btrim(s.utm_source), ''),
        NULLIF(btrim(s.utm_medium), ''),
        NULLIF(btrim(s.utm_campaign), ''),
        NULLIF(btrim(s.utm_term), ''),
        NULLIF(btrim(s.utm_content), '')
      ) <> ''
      THEN concat_ws(
        ' · ',
        NULLIF(btrim(s.utm_campaign), ''),
        NULLIF(btrim(s.utm_source), ''),
        NULLIF(btrim(s.utm_medium), ''),
        NULLIF(btrim(s.utm_term), ''),
        NULLIF(btrim(s.utm_content), '')
      )
      ELSE NULLIF(
        substring(
          regexp_replace(coalesce(s.referrer, ''), '^https?://', '')
          from '^[^/?#]+'
        ),
        ''
      )
    END AS origin_label
  FROM lead_simulations s
  LEFT JOIN lead_simulation_expenses e ON e.simulation_id = s.id
  GROUP BY s.id
) summed;

REVOKE ALL ON public.lead_simulation_summaries FROM PUBLIC, anon;
REVOKE INSERT, UPDATE, DELETE ON public.lead_simulation_summaries FROM authenticated;
GRANT SELECT ON public.lead_simulation_summaries TO authenticated, service_role;

COMMENT ON VIEW public.lead_simulation_summaries IS
  'Per-simulation annual total for the simulations page and the contact list. Inherits lead_* select policies.';

-- Currency is always BRL. The value stays 0 until the simulation is
-- stored and the annual total is known. Finding an open card still
-- returns it unchanged: the insert below is what updates value and notes.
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

  INSERT INTO deals (
    account_id, user_id, pipeline_id, stage_id, contact_id,
    title, value, currency, status
  ) VALUES (
    p_account_id, p_user_id, p_pipeline_id, p_stage_id, p_contact_id,
    p_title, 0, 'BRL', 'open'
  )
  RETURNING id INTO v_deal;

  RETURN v_deal;
END;
$$;

ALTER FUNCTION public.open_lead_deal(UUID, UUID, UUID, UUID, UUID, TEXT) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.open_lead_deal(UUID, UUID, UUID, UUID, UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.open_lead_deal(UUID, UUID, UUID, UUID, UUID, TEXT) TO service_role;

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

  -- Same lock as open_lead_deal, so overlapping simulations of one
  -- contact append their codes instead of overwriting the notes.
  PERFORM pg_advisory_xact_lock(
    hashtext('fidor.lead-deal'),
    hashtext(p_account_id::text || ':' || p_contact_id::text)
  );

  UPDATE deals
  SET
    value = (
      SELECT COALESCE(SUM(
        public.lead_expense_annual_cents(periodicity, value_cents, installments)
      ), 0)::numeric / 100
      FROM lead_simulation_expenses
      WHERE simulation_id = v_id
    ),
    currency = 'BRL',
    notes = CASE
      WHEN notes IS NULL OR btrim(notes) = '' THEN 'Simulação ' || p_code
      ELSE notes || E'\n' || 'Simulação ' || p_code
    END,
    updated_at = NOW()
  WHERE id = p_deal_id
    AND account_id = p_account_id
    AND contact_id = p_contact_id
    AND status = 'open';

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
