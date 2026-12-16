-- ============================================================
-- 070_lead_simulations.sql — raw landing simulations
--
-- A simulation is the lead's request as typed on the landing page:
-- expenses, contact fields, and visit origin. No calculated benefit
-- is stored (ADR-0002). The landing (or a curl) writes through the
-- service-role API; account members only read.
--
-- Expense category, renewal and periodicity values match
-- fidor-lps/src/content.ts so a payload the landing accepts can be
-- stored. The short code is `FD-` plus 4 unambiguous characters
-- (no 0/O, no 1/I), unique per account.
-- ============================================================

CREATE TABLE IF NOT EXISTS lead_simulations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  contact_id UUID NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
  deal_id UUID REFERENCES deals(id) ON DELETE SET NULL,
  code TEXT NOT NULL CHECK (code ~ '^FD-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}$'),
  contact_name TEXT NOT NULL,
  company TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  utm_source TEXT,
  utm_medium TEXT,
  utm_campaign TEXT,
  utm_term TEXT,
  utm_content TEXT,
  referrer TEXT,
  landing_path TEXT,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (account_id, code)
);

CREATE INDEX IF NOT EXISTS lead_simulations_contact_id_idx
  ON lead_simulations (contact_id);

CREATE INDEX IF NOT EXISTS lead_simulations_account_id_idx
  ON lead_simulations (account_id);

CREATE TABLE IF NOT EXISTS lead_simulation_expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  simulation_id UUID NOT NULL REFERENCES lead_simulations(id) ON DELETE CASCADE,
  position INTEGER NOT NULL CHECK (position >= 0),
  category TEXT NOT NULL CHECK (category IN (
    'Plano de saúde',
    'Plano odontológico',
    'Seguro de vida',
    'Vale-refeição (VR)',
    'Vale-alimentação (VA)',
    'Vale-transporte (VT)',
    'Patrimonial',
    'Frota',
    'Responsabilidade civil',
    'Cyber',
    'Garantia',
    'Cargas',
    'Outros seguros ou benefícios'
  )),
  supplier TEXT NOT NULL,
  renewal TEXT NOT NULL CHECK (renewal IN (
    'Em até 1 mês',
    'De 1 a 3 meses',
    'De 3 a 6 meses',
    'De 6 meses a 1 ano',
    'Mais de 1 ano',
    'Não sei'
  )),
  periodicity TEXT NOT NULL CHECK (periodicity IN ('Mensal', 'Anual', 'Parcelado')),
  value_cents INTEGER NOT NULL CHECK (value_cents > 0),
  installments INTEGER,
  UNIQUE (simulation_id, position),
  CHECK (
    (periodicity = 'Parcelado' AND installments BETWEEN 2 AND 12)
    OR (periodicity <> 'Parcelado' AND installments IS NULL)
  )
);

CREATE TABLE IF NOT EXISTS lead_settings (
  account_id UUID PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
  pipeline_id UUID NOT NULL REFERENCES pipelines(id) ON DELETE CASCADE
);

ALTER TABLE lead_simulations ENABLE ROW LEVEL SECURITY;
ALTER TABLE lead_simulation_expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE lead_settings ENABLE ROW LEVEL SECURITY;

-- Members of the account can read. There is no write policy: inserts
-- come from the service role, which bypasses RLS.
DROP POLICY IF EXISTS lead_simulations_select ON lead_simulations;
CREATE POLICY lead_simulations_select ON lead_simulations FOR SELECT
  USING (is_account_member(account_id));

DROP POLICY IF EXISTS lead_simulation_expenses_select ON lead_simulation_expenses;
CREATE POLICY lead_simulation_expenses_select ON lead_simulation_expenses FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM lead_simulations
      WHERE lead_simulations.id = lead_simulation_expenses.simulation_id
        AND is_account_member(lead_simulations.account_id)
    )
  );

DROP POLICY IF EXISTS lead_settings_select ON lead_settings;
CREATE POLICY lead_settings_select ON lead_settings FOR SELECT
  USING (is_account_member(account_id));

REVOKE INSERT, UPDATE, DELETE ON TABLE lead_simulations FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON TABLE lead_simulation_expenses FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON TABLE lead_settings FROM anon, authenticated;

GRANT SELECT ON TABLE lead_simulations, lead_simulation_expenses, lead_settings TO authenticated;
GRANT ALL ON TABLE lead_simulations, lead_simulation_expenses, lead_settings TO service_role;

-- Joining another account deletes the caller's empty personal account.
-- These tables are domain data, so redeem_invitation must refuse while
-- they still have rows. Body copied from 047 with the two new checks.
CREATE OR REPLACE FUNCTION public.redeem_invitation(
  p_token_hash TEXT
) RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id UUID := auth.uid();
  v_inv account_invitations%ROWTYPE;
  v_old_account_id UUID;
  v_old_account_owner UUID;
  v_has_other_members BOOLEAN;
  v_has_data BOOLEAN;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_inv
  FROM account_invitations
  WHERE token_hash = p_token_hash
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invitation not found' USING ERRCODE = '22023';
  END IF;
  IF v_inv.accepted_at IS NOT NULL THEN
    RAISE EXCEPTION 'Invitation has already been redeemed'
      USING ERRCODE = '22023';
  END IF;
  IF v_inv.expires_at <= NOW() THEN
    RAISE EXCEPTION 'Invitation has expired' USING ERRCODE = '22023';
  END IF;

  SELECT p.account_id, a.owner_user_id
  INTO v_old_account_id, v_old_account_owner
  FROM profiles p
  JOIN accounts a ON a.id = p.account_id
  WHERE p.user_id = v_caller_id
  FOR UPDATE OF p, a;

  IF v_old_account_id IS NULL THEN
    RAISE EXCEPTION 'Caller has no profile' USING ERRCODE = '42501';
  END IF;

  IF v_old_account_id = v_inv.account_id THEN
    RAISE EXCEPTION 'You are already a member of this account'
      USING ERRCODE = '23505';
  END IF;

  IF v_old_account_owner <> v_caller_id THEN
    RAISE EXCEPTION 'You are already in a shared account; sign up with a different email to join this one'
      USING ERRCODE = '23505';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM profiles
    WHERE account_id = v_old_account_id
      AND user_id <> v_caller_id
  ) INTO v_has_other_members;

  IF v_has_other_members THEN
    RAISE EXCEPTION 'Your account has other members; remove them or transfer ownership before joining another account'
      USING ERRCODE = '23505';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM contacts WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM conversations WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM broadcasts WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM automations WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM automation_logs WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM automation_pending_executions WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM flows WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM flow_runs WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM pipelines WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM deals WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM message_templates WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM tags WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM custom_fields WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM contact_notes WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM whatsapp_config WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM api_keys WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM webhook_endpoints WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM quick_replies WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM notifications WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM ai_configs WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM ai_knowledge_documents WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM ai_knowledge_chunks WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM ai_usage_log WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM lead_simulations WHERE account_id = v_old_account_id
    UNION ALL SELECT 1 FROM lead_settings WHERE account_id = v_old_account_id
    LIMIT 1
  ) INTO v_has_data;

  IF v_has_data THEN
    RAISE EXCEPTION 'Your account already contains data; sign up with a different email to join this one'
      USING ERRCODE = '23505';
  END IF;

  UPDATE profiles
  SET account_id = v_inv.account_id,
      account_role = v_inv.role
  WHERE user_id = v_caller_id;

  UPDATE account_invitations
  SET accepted_at = NOW(),
      accepted_by_user_id = v_caller_id
  WHERE id = v_inv.id;

  DELETE FROM accounts WHERE id = v_old_account_id;

  RETURN v_inv.account_id;
END;
$$;

ALTER FUNCTION public.redeem_invitation(TEXT) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.redeem_invitation(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.redeem_invitation(TEXT) TO authenticated;
