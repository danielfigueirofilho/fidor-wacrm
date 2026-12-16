-- ============================================================
-- 073_lead_simulation_summaries.sql — list row per simulation
--
-- One row per landing simulation, with the total the lead typed
-- (sum of value_cents, no periodicity conversion) and the expense
-- count. The simulations page sorts and pages on this view. The
-- contact list reads total_cents of the latest row per contact.
--
-- security_invoker keeps the lead_* select policies in force, so a
-- member only sees simulations of their own account. Accent folding
-- maps uppercase accents before lower() so it does not depend on the
-- database locale.
-- ============================================================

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
    COALESCE(SUM(e.value_cents), 0)::bigint AS total_cents,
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
  'Per-simulation typed total (sum of value_cents) for the simulations page and the contact list. Inherits lead_* select policies.';
