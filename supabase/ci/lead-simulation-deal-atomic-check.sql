-- Card and simulation commit together (migration 075). Rolls back.
-- Run after the migrations, as postgres:
--   docker exec -i supabase_db_wacrm psql -U postgres -d postgres -v ON_ERROR_STOP=1 < supabase/ci/lead-simulation-deal-atomic-check.sql
--
-- The worked example matches src/lib/leads/annual-total.test.ts and
-- supabase/ci/lead-annual-deal-check.sql:
-- Mensal 100000 × 12 + Anual 100000 + Parcelado 25000 × 4 = 1400000 cents
-- = R$ 14.000,00 on the card. The next simulation is Anual 50000 cents
-- = R$ 500,00.
--
-- value_cents is INTEGER. 2147483648 is one past the limit (2147483647).
BEGIN;

INSERT INTO auth.users (id, email) VALUES
  ('19000000-0000-4000-8000-000000000001', 'atomic-a@ci.test');

DO $$
DECLARE
  v_a UUID;
  v_user UUID := '19000000-0000-4000-8000-000000000001';
  v_contact UUID := '19000000-0000-4000-8000-0000000000a1';
  v_other UUID := '19000000-0000-4000-8000-0000000000a2';
  v_pipeline UUID := '19000000-0000-4000-8000-0000000000b1';
  v_stage UUID := '19000000-0000-4000-8000-0000000000c1';
  v_worked JSONB := '[
    {"position":0,"category":"Frota","supplier":"Porto","renewal":"Não sei","periodicity":"Mensal","value_cents":100000,"installments":null},
    {"position":1,"category":"Cyber","supplier":"Outra","renewal":"Não sei","periodicity":"Anual","value_cents":100000,"installments":null},
    {"position":2,"category":"Garantia","supplier":"Porto","renewal":"Não sei","periodicity":"Parcelado","value_cents":25000,"installments":4}
  ]'::jsonb;
  v_next JSONB := '[
    {"position":0,"category":"Cyber","supplier":"Outra","renewal":"Não sei","periodicity":"Anual","value_cents":50000,"installments":null}
  ]'::jsonb;
  v_overflow JSONB := '[
    {"position":0,"category":"Frota","supplier":"Porto","renewal":"Não sei","periodicity":"Mensal","value_cents":2147483648,"installments":null}
  ]'::jsonb;
  v_stored JSONB;
  v_deal UUID;
  v_value NUMERIC;
  v_currency TEXT;
  v_notes TEXT;
  v_title TEXT;
  v_count INTEGER;
  v_sims INTEGER;
  v_message TEXT;
BEGIN
  SELECT account_id INTO v_a FROM profiles WHERE user_id = v_user;
  IF v_a IS NULL THEN
    RAISE EXCEPTION 'signup trigger did not create the atomic account';
  END IF;

  UPDATE accounts SET default_currency = 'USD' WHERE id = v_a;

  INSERT INTO contacts (id, user_id, account_id, phone) VALUES
    (v_contact, v_user, v_a, '15551900001'),
    (v_other, v_user, v_a, '15551900002');

  INSERT INTO pipelines (id, user_id, account_id, name) VALUES
    (v_pipeline, v_user, v_a, 'Leads do site');

  INSERT INTO pipeline_stages (id, pipeline_id, name, position) VALUES
    (v_stage, v_pipeline, 'Novo', 0);

  v_stored := public.store_lead_simulation(
    v_a, v_user, v_contact, v_pipeline, v_stage, 'Ácme Ltda',
    'FD-AAAA', 'José', 'Ácme Ltda', 'jose@acme.test', '11999990001',
    NULL, NULL, NULL, NULL, NULL, NULL, NULL,
    '2026-06-15T15:30:00Z', v_worked
  );
  v_deal := (v_stored->>'deal_id')::uuid;

  SELECT COUNT(*) INTO v_count FROM deals WHERE contact_id = v_contact;
  IF v_count IS DISTINCT FROM 1 THEN
    RAISE EXCEPTION 'first store created % cards', v_count;
  END IF;

  SELECT value, currency, notes, title
  INTO v_value, v_currency, v_notes, v_title
  FROM deals WHERE id = v_deal;

  IF v_value IS DISTINCT FROM 14000.00 THEN
    RAISE EXCEPTION 'card value is % — expected 14000.00', v_value;
  END IF;
  IF v_currency IS DISTINCT FROM 'BRL' THEN
    RAISE EXCEPTION 'card currency is % — expected BRL on a USD account', v_currency;
  END IF;
  IF v_notes IS DISTINCT FROM 'Simulação FD-AAAA' THEN
    RAISE EXCEPTION 'card notes are [%]', v_notes;
  END IF;
  IF v_title IS DISTINCT FROM 'Ácme Ltda' THEN
    RAISE EXCEPTION 'card title is [%]', v_title;
  END IF;

  UPDATE deals
  SET notes = notes || E'\nLigar amanhã'
  WHERE id = v_deal;

  v_stored := public.store_lead_simulation(
    v_a, v_user, v_contact, v_pipeline, v_stage, 'Outro título',
    'FD-BBBB', 'José', 'Ácme Ltda', 'jose@acme.test', '11999990001',
    NULL, NULL, NULL, NULL, NULL, NULL, NULL,
    '2026-06-16T15:30:00Z', v_next
  );
  IF (v_stored->>'deal_id')::uuid IS DISTINCT FROM v_deal THEN
    RAISE EXCEPTION 'second store opened another card';
  END IF;

  SELECT value, notes, title, COUNT(*) OVER ()
  INTO v_value, v_notes, v_title, v_count
  FROM deals WHERE contact_id = v_contact;

  IF v_count IS DISTINCT FROM 1 THEN
    RAISE EXCEPTION 'second store left % cards', v_count;
  END IF;
  IF v_value IS DISTINCT FROM 500.00 THEN
    RAISE EXCEPTION 'updated card value is % — expected 500.00', v_value;
  END IF;
  IF v_notes IS DISTINCT FROM E'Simulação FD-AAAA\nLigar amanhã\nSimulação FD-BBBB' THEN
    RAISE EXCEPTION 'updated card notes are [%]', v_notes;
  END IF;
  IF v_title IS DISTINCT FROM 'Ácme Ltda' THEN
    RAISE EXCEPTION 'card title changed to %', v_title;
  END IF;

  BEGIN
    PERFORM public.store_lead_simulation(
      v_a, v_user, v_contact, v_pipeline, v_stage, 'Ácme Ltda',
      'FD-AAAA', 'José', 'Ácme Ltda', 'jose@acme.test', '11999990001',
      NULL, NULL, NULL, NULL, NULL, NULL, NULL,
      '2026-06-16T16:00:00Z', v_next
    );
    RAISE EXCEPTION 'duplicate code should have aborted the store';
  EXCEPTION
    WHEN unique_violation THEN
      NULL;
  END;

  SELECT COUNT(*) INTO v_count FROM deals WHERE contact_id = v_contact;
  SELECT COUNT(*) INTO v_sims FROM lead_simulations WHERE contact_id = v_contact;
  SELECT notes INTO v_notes FROM deals WHERE id = v_deal;
  IF v_count IS DISTINCT FROM 1 OR v_sims IS DISTINCT FROM 2 THEN
    RAISE EXCEPTION 'duplicate code left % cards and % simulations', v_count, v_sims;
  END IF;
  IF v_notes IS DISTINCT FROM E'Simulação FD-AAAA\nLigar amanhã\nSimulação FD-BBBB' THEN
    RAISE EXCEPTION 'duplicate code rewrote notes to [%]', v_notes;
  END IF;

  v_stored := public.store_lead_simulation(
    v_a, v_user, v_contact, v_pipeline, v_stage, 'Ácme Ltda',
    'FD-CCCC', 'José', 'Ácme Ltda', 'jose@acme.test', '11999990001',
    NULL, NULL, NULL, NULL, NULL, NULL, NULL,
    '2026-06-16T16:30:00Z', v_next
  );
  IF (v_stored->>'deal_id')::uuid IS DISTINCT FROM v_deal THEN
    RAISE EXCEPTION 'retry after a duplicate code opened another card';
  END IF;
  SELECT COUNT(*) INTO v_count FROM deals WHERE contact_id = v_contact;
  SELECT notes INTO v_notes FROM deals WHERE id = v_deal;
  IF v_count IS DISTINCT FROM 1 THEN
    RAISE EXCEPTION 'retry left % cards', v_count;
  END IF;
  IF v_notes IS DISTINCT FROM E'Simulação FD-AAAA\nLigar amanhã\nSimulação FD-BBBB\nSimulação FD-CCCC' THEN
    RAISE EXCEPTION 'retry notes are [%]', v_notes;
  END IF;

  BEGIN
    PERFORM public.store_lead_simulation(
      v_a, v_user, v_other, v_pipeline, v_stage, 'Nova Ltda',
      'FD-DDDD', 'Ana', 'Nova Ltda', 'ana@nova.test', '11999990002',
      NULL, NULL, NULL, NULL, NULL, NULL, NULL,
      '2026-06-17T15:30:00Z', v_overflow
    );
    RAISE EXCEPTION 'integer overflow should have aborted the new card';
  EXCEPTION
    WHEN numeric_value_out_of_range THEN
      GET STACKED DIAGNOSTICS v_message = MESSAGE_TEXT;
  END;
  IF v_message NOT LIKE '%out of range for type integer%' THEN
    RAISE EXCEPTION 'unexpected overflow message: %', v_message;
  END IF;

  SELECT COUNT(*) INTO v_count FROM deals WHERE contact_id = v_other;
  SELECT COUNT(*) INTO v_sims FROM lead_simulations WHERE contact_id = v_other;
  IF v_count IS DISTINCT FROM 0 OR v_sims IS DISTINCT FROM 0 THEN
    RAISE EXCEPTION 'overflow left % cards and % simulations for a new contact', v_count, v_sims;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM contacts WHERE id = v_other) THEN
    RAISE EXCEPTION 'overflow removed the contact that was saved before the card';
  END IF;

  BEGIN
    PERFORM public.store_lead_simulation(
      v_a, v_user, v_contact, v_pipeline, v_stage, 'Ácme Ltda',
      'FD-EEEE', 'José', 'Ácme Ltda', 'jose@acme.test', '11999990001',
      NULL, NULL, NULL, NULL, NULL, NULL, NULL,
      '2026-06-17T16:30:00Z', v_overflow
    );
    RAISE EXCEPTION 'integer overflow should have aborted the card update';
  EXCEPTION
    WHEN numeric_value_out_of_range THEN
      GET STACKED DIAGNOSTICS v_message = MESSAGE_TEXT;
  END;
  IF v_message NOT LIKE '%out of range for type integer%' THEN
    RAISE EXCEPTION 'unexpected overflow message on open card: %', v_message;
  END IF;

  SELECT value, notes, title INTO v_value, v_notes, v_title
  FROM deals WHERE id = v_deal;
  SELECT COUNT(*) INTO v_count FROM deals WHERE contact_id = v_contact;
  SELECT COUNT(*) INTO v_sims
  FROM lead_simulations
  WHERE contact_id = v_contact AND code = 'FD-EEEE';
  IF v_count IS DISTINCT FROM 1 OR v_sims IS DISTINCT FROM 0 THEN
    RAISE EXCEPTION 'overflow on an open card left % cards and % failed simulations', v_count, v_sims;
  END IF;
  IF v_value IS DISTINCT FROM 500.00
     OR v_notes IS DISTINCT FROM E'Simulação FD-AAAA\nLigar amanhã\nSimulação FD-BBBB\nSimulação FD-CCCC'
     OR v_title IS DISTINCT FROM 'Ácme Ltda' THEN
    RAISE EXCEPTION 'open card changed after a failed store: % [%] title %', v_value, v_notes, v_title;
  END IF;

  RAISE NOTICE 'lead simulation and deal atomic checks passed';
END;
$$;

ROLLBACK;
