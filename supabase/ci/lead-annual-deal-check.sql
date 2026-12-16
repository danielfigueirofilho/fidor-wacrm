-- Card value, BRL currency and appended simulation codes (migration 074).
-- Rolls back. Run after the migrations, as postgres:
--   docker exec -i supabase_db_wacrm psql -U postgres -d postgres -v ON_ERROR_STOP=1 < supabase/ci/lead-annual-deal-check.sql
--
-- The worked example matches src/lib/leads/annual-total.test.ts:
-- Mensal 100000 × 12 + Anual 100000 + Parcelado 25000 × 4 = 1400000 cents
-- = R$ 14.000,00 on the card.
BEGIN;

INSERT INTO auth.users (id, email) VALUES
  ('17000000-0000-4000-8000-000000000001', 'deal-a@ci.test');

DO $$
DECLARE
  v_a UUID;
  v_deal UUID;
  v_won UUID := '17000000-0000-4000-8000-0000000000d2';
  v_value NUMERIC;
  v_currency TEXT;
  v_notes TEXT;
  v_title TEXT;
  v_count INTEGER;
  v_won_value NUMERIC;
  v_won_currency TEXT;
  v_won_notes TEXT;
BEGIN
  SELECT account_id INTO v_a
  FROM profiles
  WHERE user_id = '17000000-0000-4000-8000-000000000001';
  IF v_a IS NULL THEN
    RAISE EXCEPTION 'signup trigger did not create the deal account';
  END IF;

  UPDATE accounts SET default_currency = 'USD' WHERE id = v_a;

  INSERT INTO contacts (id, user_id, account_id, phone) VALUES
    ('17000000-0000-4000-8000-0000000000a1', '17000000-0000-4000-8000-000000000001', v_a, '15551700001');

  INSERT INTO pipelines (id, user_id, account_id, name) VALUES
    ('17000000-0000-4000-8000-0000000000b1', '17000000-0000-4000-8000-000000000001', v_a, 'Leads do site');

  INSERT INTO pipeline_stages (id, pipeline_id, name, position) VALUES
    ('17000000-0000-4000-8000-0000000000c1', '17000000-0000-4000-8000-0000000000b1', 'Novo', 0);

  v_deal := public.open_lead_deal(
    v_a,
    '17000000-0000-4000-8000-000000000001',
    '17000000-0000-4000-8000-0000000000a1',
    '17000000-0000-4000-8000-0000000000b1',
    '17000000-0000-4000-8000-0000000000c1',
    'Ácme Ltda'
  );

  IF public.open_lead_deal(
    v_a,
    '17000000-0000-4000-8000-000000000001',
    '17000000-0000-4000-8000-0000000000a1',
    '17000000-0000-4000-8000-0000000000b1',
    '17000000-0000-4000-8000-0000000000c1',
    'Outro título'
  ) IS DISTINCT FROM v_deal THEN
    RAISE EXCEPTION 'a second open call created another card';
  END IF;

  SELECT COUNT(*) INTO v_count
  FROM deals
  WHERE contact_id = '17000000-0000-4000-8000-0000000000a1';
  IF v_count IS DISTINCT FROM 1 THEN
    RAISE EXCEPTION 'open_lead_deal created % cards', v_count;
  END IF;

  SELECT value, currency, notes, title
  INTO v_value, v_currency, v_notes, v_title
  FROM deals
  WHERE id = v_deal;

  IF v_currency IS DISTINCT FROM 'BRL' THEN
    RAISE EXCEPTION 'new card currency is % — expected BRL on a USD account', v_currency;
  END IF;
  IF v_value IS DISTINCT FROM 0 THEN
    RAISE EXCEPTION 'new card value is % before the simulation', v_value;
  END IF;
  IF v_title IS DISTINCT FROM 'Ácme Ltda' THEN
    RAISE EXCEPTION 'open card title changed to %', v_title;
  END IF;

  PERFORM public.insert_lead_simulation(
    v_a,
    '17000000-0000-4000-8000-0000000000a1',
    v_deal,
    'FD-AAAA',
    'José',
    'Ácme Ltda',
    'jose@acme.test',
    '11999990001',
    NULL, NULL, NULL, NULL, NULL, NULL, NULL,
    '2026-06-15T15:30:00Z',
    '[
      {"position":0,"category":"Frota","supplier":"Porto","renewal":"Não sei","periodicity":"Mensal","value_cents":100000,"installments":null},
      {"position":1,"category":"Cyber","supplier":"Outra","renewal":"Não sei","periodicity":"Anual","value_cents":100000,"installments":null},
      {"position":2,"category":"Garantia","supplier":"Porto","renewal":"Não sei","periodicity":"Parcelado","value_cents":25000,"installments":4}
    ]'::jsonb
  );

  SELECT value, currency, notes
  INTO v_value, v_currency, v_notes
  FROM deals
  WHERE id = v_deal;

  IF v_value IS DISTINCT FROM 14000.00 THEN
    RAISE EXCEPTION 'card value is % — expected 14000.00', v_value;
  END IF;
  IF v_currency IS DISTINCT FROM 'BRL' THEN
    RAISE EXCEPTION 'card currency is %', v_currency;
  END IF;
  IF v_notes IS DISTINCT FROM 'Simulação FD-AAAA' THEN
    RAISE EXCEPTION 'card notes are [%]', v_notes;
  END IF;

  UPDATE deals
  SET notes = notes || E'\nLigar amanhã'
  WHERE id = v_deal;

  PERFORM public.insert_lead_simulation(
    v_a,
    '17000000-0000-4000-8000-0000000000a1',
    v_deal,
    'FD-BBBB',
    'José',
    'Ácme Ltda',
    'jose@acme.test',
    '11999990001',
    NULL, NULL, NULL, NULL, NULL, NULL, NULL,
    '2026-06-16T15:30:00Z',
    '[
      {"position":0,"category":"Cyber","supplier":"Outra","renewal":"Não sei","periodicity":"Anual","value_cents":50000,"installments":null}
    ]'::jsonb
  );

  SELECT value, notes, title
  INTO v_value, v_notes, v_title
  FROM deals
  WHERE id = v_deal;

  IF v_value IS DISTINCT FROM 500.00 THEN
    RAISE EXCEPTION 'updated card value is % — expected 500.00', v_value;
  END IF;
  IF v_notes IS DISTINCT FROM E'Simulação FD-AAAA\nLigar amanhã\nSimulação FD-BBBB' THEN
    RAISE EXCEPTION 'updated card notes are [%]', v_notes;
  END IF;
  IF v_title IS DISTINCT FROM 'Ácme Ltda' THEN
    RAISE EXCEPTION 'card title changed to %', v_title;
  END IF;

  INSERT INTO deals (
    id, user_id, account_id, pipeline_id, stage_id, contact_id,
    title, value, currency, notes, status
  ) VALUES (
    v_won,
    '17000000-0000-4000-8000-000000000001',
    v_a,
    '17000000-0000-4000-8000-0000000000b1',
    '17000000-0000-4000-8000-0000000000c1',
    '17000000-0000-4000-8000-0000000000a1',
    'Fechado',
    1,
    'USD',
    'fechado',
    'won'
  );

  PERFORM public.insert_lead_simulation(
    v_a,
    '17000000-0000-4000-8000-0000000000a1',
    v_won,
    'FD-CCCC',
    'José',
    'Ácme Ltda',
    'jose@acme.test',
    '11999990001',
    NULL, NULL, NULL, NULL, NULL, NULL, NULL,
    '2026-06-17T15:30:00Z',
    '[
      {"position":0,"category":"Frota","supplier":"Porto","renewal":"Não sei","periodicity":"Mensal","value_cents":100000,"installments":null}
    ]'::jsonb
  );

  SELECT value, currency, notes
  INTO v_won_value, v_won_currency, v_won_notes
  FROM deals
  WHERE id = v_won;
  IF v_won_value IS DISTINCT FROM 1
     OR v_won_currency IS DISTINCT FROM 'USD'
     OR v_won_notes IS DISTINCT FROM 'fechado' THEN
    RAISE EXCEPTION 'won card was rewritten: % % [%]', v_won_value, v_won_currency, v_won_notes;
  END IF;

  SELECT value, notes INTO v_value, v_notes FROM deals WHERE id = v_deal;
  IF v_value IS DISTINCT FROM 500.00
     OR v_notes IS DISTINCT FROM E'Simulação FD-AAAA\nLigar amanhã\nSimulação FD-BBBB' THEN
    RAISE EXCEPTION 'open card changed while stamping a won card';
  END IF;

  RAISE NOTICE 'lead annual deal checks passed';
END;
$$;

ROLLBACK;
