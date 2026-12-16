-- Totals, accent search, origin label and cross-account visibility for
-- lead_simulation_summaries (migration 073). Rolls back. Run after the
-- migrations, as postgres:
--   docker exec -i supabase_db_wacrm psql -U postgres -d postgres -v ON_ERROR_STOP=1 < supabase/ci/lead-simulation-summaries-check.sql
BEGIN;

INSERT INTO auth.users (id, email) VALUES
  ('14000000-0000-4000-8000-000000000001', 'sim-a@ci.test');

-- 077: the second signup needs a live invite, and still owns a
-- separate account because the invite is not redeemed.
INSERT INTO account_invitations (account_id, token_hash, role, expires_at)
SELECT account_id,
       encode(extensions.digest('ci-sim-summaries-b', 'sha256'), 'hex'),
       'agent',
       NOW() + INTERVAL '1 day'
FROM profiles
WHERE user_id = '14000000-0000-4000-8000-000000000001';

INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
  ('14000000-0000-4000-8000-000000000002', 'sim-b@ci.test',
   '{"invite_token":"ci-sim-summaries-b"}'::jsonb);

DO $$
DECLARE
  v_a UUID;
  v_b UUID;
  v_label TEXT;
  v_search TEXT;
  v_origin_search TEXT;
  v_total BIGINT;
  v_count INTEGER;
BEGIN
  SELECT account_id INTO v_a FROM profiles WHERE user_id = '14000000-0000-4000-8000-000000000001';
  SELECT account_id INTO v_b FROM profiles WHERE user_id = '14000000-0000-4000-8000-000000000002';
  IF v_a IS NULL OR v_b IS NULL OR v_a = v_b THEN
    RAISE EXCEPTION 'signup trigger did not create two simulation accounts';
  END IF;
  IF public.lead_expense_annual_cents('Mensal', 100000, NULL) IS DISTINCT FROM 1200000
     OR public.lead_expense_annual_cents('Anual', 100000, NULL) IS DISTINCT FROM 100000
     OR public.lead_expense_annual_cents('Parcelado', 25000, 4) IS DISTINCT FROM 100000 THEN
    RAISE EXCEPTION 'lead_expense_annual_cents does not match the worked example';
  END IF;
  PERFORM set_config('ci.sim_account_a', v_a::text, true);
  PERFORM set_config('ci.sim_account_b', v_b::text, true);

  INSERT INTO contacts (id, user_id, account_id, phone) VALUES
    ('14000000-0000-4000-8000-0000000000a1', '14000000-0000-4000-8000-000000000001', v_a, '15551400001'),
    ('14000000-0000-4000-8000-0000000000b1', '14000000-0000-4000-8000-000000000002', v_b, '15551400002');

  -- Mensal 10 mil × 12 + Anual 10 mil = 130 mil cents. Same factors as
  -- lead_expense_annual_cents and src/lib/leads/annual-total.test.ts.
  INSERT INTO lead_simulations (
    id, account_id, contact_id, code, contact_name, company, email, phone,
    utm_campaign, utm_source, submitted_at
  ) VALUES (
    '14000000-0000-4000-8000-0000000000c1', v_a,
    '14000000-0000-4000-8000-0000000000a1', 'FD-AAAA',
    'José da Silva', 'Ácme Ltda', 'jose@acme.test', '11999990001',
    'Verão', 'Google', '2026-06-15T15:30:00Z'
  );
  INSERT INTO lead_simulation_expenses (
    simulation_id, position, category, supplier, renewal, periodicity, value_cents
  ) VALUES
    ('14000000-0000-4000-8000-0000000000c1', 0, 'Frota', 'Porto', 'Não sei', 'Mensal', 1000000),
    ('14000000-0000-4000-8000-0000000000c1', 1, 'Cyber', 'Outra', 'Não sei', 'Anual', 1000000);

  INSERT INTO lead_simulations (
    id, account_id, contact_id, code, contact_name, company, email, phone,
    referrer, submitted_at
  ) VALUES (
    '14000000-0000-4000-8000-0000000000c2', v_a,
    '14000000-0000-4000-8000-0000000000a1', 'FD-BBBB',
    'Ana Lima', 'Lima SA', 'ana@lima.test', '11999990002',
    'https://blog.example/post', '2026-03-01T10:00:00Z'
  );
  INSERT INTO lead_simulation_expenses (
    simulation_id, position, category, supplier, renewal, periodicity, value_cents
  ) VALUES (
    '14000000-0000-4000-8000-0000000000c2', 0, 'Frota', 'Porto', 'Não sei', 'Mensal', 5000
  );

  INSERT INTO lead_simulations (
    id, account_id, contact_id, code, contact_name, company, email, phone, submitted_at
  ) VALUES (
    '14000000-0000-4000-8000-0000000000c3', v_a,
    '14000000-0000-4000-8000-0000000000a1', 'FD-CCCC',
    'Sem Despesa', 'Vazia', 'vazia@test', '11999990003',
    '2026-01-01T00:00:00Z'
  );

  INSERT INTO lead_simulations (
    id, account_id, contact_id, code, contact_name, company, email, phone, submitted_at
  ) VALUES (
    '14000000-0000-4000-8000-0000000000c4', v_b,
    '14000000-0000-4000-8000-0000000000b1', 'FD-ZZZZ',
    'José da Silva', 'Ácme Ltda', 'jose@other.test', '11999990004',
    '2026-07-01T00:00:00Z'
  );
  INSERT INTO lead_simulation_expenses (
    simulation_id, position, category, supplier, renewal, periodicity, value_cents
  ) VALUES (
    '14000000-0000-4000-8000-0000000000c4', 0, 'Cyber', 'Alheio', 'Não sei', 'Mensal', 999
  );

  SELECT total_cents, expense_count, origin_label, search_text, origin_search
  INTO v_total, v_count, v_label, v_search, v_origin_search
  FROM lead_simulation_summaries
  WHERE id = '14000000-0000-4000-8000-0000000000c1';

  IF v_total IS DISTINCT FROM 13000000 THEN
    RAISE EXCEPTION 'total_cents is % — expected the annual total 13000000', v_total;
  END IF;
  IF v_count IS DISTINCT FROM 2 THEN
    RAISE EXCEPTION 'expense_count is %', v_count;
  END IF;
  IF v_label IS DISTINCT FROM 'Verão · Google' THEN
    RAISE EXCEPTION 'origin_label is %', v_label;
  END IF;
  IF v_search IS DISTINCT FROM 'fd-aaaa jose da silva acme ltda' THEN
    RAISE EXCEPTION 'search_text is %', v_search;
  END IF;
  IF v_origin_search NOT LIKE '%verao%' OR v_origin_search NOT LIKE '%google%' THEN
    RAISE EXCEPTION 'origin_search is %', v_origin_search;
  END IF;

  SELECT origin_label, total_cents INTO v_label, v_total
  FROM lead_simulation_summaries
  WHERE id = '14000000-0000-4000-8000-0000000000c2';
  IF v_label IS DISTINCT FROM 'blog.example' THEN
    RAISE EXCEPTION 'referrer origin is %', v_label;
  END IF;
  IF v_total IS DISTINCT FROM 60000 THEN
    RAISE EXCEPTION 'Mensal 5000 annual total is %', v_total;
  END IF;

  SELECT total_cents, expense_count INTO v_total, v_count
  FROM lead_simulation_summaries
  WHERE id = '14000000-0000-4000-8000-0000000000c3';
  IF v_total IS DISTINCT FROM 0 OR v_count IS DISTINCT FROM 0 THEN
    RAISE EXCEPTION 'simulation without expenses has total % count %', v_total, v_count;
  END IF;
END;
$$;

SELECT set_config(
  'request.jwt.claims',
  '{"sub":"14000000-0000-4000-8000-000000000001","role":"authenticated"}',
  true
);
SET LOCAL ROLE authenticated;

DO $$
DECLARE
  v_codes TEXT;
  v_total BIGINT;
BEGIN
  SELECT string_agg(code, ',' ORDER BY code) INTO v_codes
  FROM lead_simulation_summaries;

  IF v_codes IS NULL
     OR v_codes NOT LIKE '%FD-AAAA%'
     OR v_codes NOT LIKE '%FD-BBBB%'
     OR v_codes NOT LIKE '%FD-CCCC%' THEN
    RAISE EXCEPTION 'own simulations are missing: %', v_codes;
  END IF;
  IF v_codes LIKE '%FD-ZZZZ%' THEN
    RAISE EXCEPTION 'another account simulation is visible: %', v_codes;
  END IF;

  SELECT total_cents INTO v_total
  FROM lead_simulation_summaries
  WHERE code = 'FD-AAAA';
  IF v_total IS DISTINCT FROM 13000000 THEN
    RAISE EXCEPTION 'total under the member role is %', v_total;
  END IF;

  BEGIN
    INSERT INTO lead_simulations (
      account_id, contact_id, code, contact_name, company, email, phone
    ) VALUES (
      current_setting('ci.sim_account_a')::uuid,
      '14000000-0000-4000-8000-0000000000a1',
      'FD-DDDD', 'Novo', 'Nova', 'novo@test', '11999990005'
    );
    RAISE EXCEPTION 'a member inserted a simulation';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  RAISE NOTICE 'lead simulation summaries checks passed';
END;
$$;

ROLLBACK;
