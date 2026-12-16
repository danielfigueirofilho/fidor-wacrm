-- Deleting a contact keeps its simulations and expenses (migration 076).
-- contact_id becomes NULL; the summary view still lists the rows.
-- Rolls back. Run after the migrations, as postgres:
--   docker exec -i supabase_db_wacrm psql -U postgres -d postgres -v ON_ERROR_STOP=1 < supabase/ci/lead-simulation-survives-contact-check.sql
--
-- Worked example: Mensal 100000 cents is 1200000 annual; Anual 50000
-- stays 50000. Same factors as lead_expense_annual_cents.
BEGIN;

INSERT INTO auth.users (id, email) VALUES
  ('21000000-0000-4000-8000-000000000001', 'survives-contact@ci.test');

DO $$
DECLARE
  v_account UUID;
  v_contact UUID := '21000000-0000-4000-8000-0000000000a1';
  v_other UUID := '21000000-0000-4000-8000-0000000000a2';
  v_sim1 UUID := '21000000-0000-4000-8000-0000000000c1';
  v_sim2 UUID := '21000000-0000-4000-8000-0000000000c2';
  v_kept UUID := '21000000-0000-4000-8000-0000000000c3';
  v_null_count INTEGER;
  v_expense_count INTEGER;
  v_name TEXT;
  v_total BIGINT;
  v_kept_contact UUID;
BEGIN
  SELECT account_id INTO v_account
  FROM profiles
  WHERE user_id = '21000000-0000-4000-8000-000000000001';
  IF v_account IS NULL THEN
    RAISE EXCEPTION 'signup trigger did not create the survives-contact account';
  END IF;

  INSERT INTO contacts (id, user_id, account_id, phone) VALUES
    (v_contact, '21000000-0000-4000-8000-000000000001', v_account, '15552100001'),
    (v_other, '21000000-0000-4000-8000-000000000001', v_account, '15552100002');

  INSERT INTO lead_simulations (
    id, account_id, contact_id, code, contact_name, company, email, phone
  ) VALUES
    (v_sim1, v_account, v_contact, 'FD-ABCD', 'Marina Dias', 'Dias SA', 'marina@dias.test', '11988880001'),
    (v_sim2, v_account, v_contact, 'FD-EFGH', 'Marina Dias', 'Dias SA', 'marina@dias.test', '11988880001'),
    (v_kept, v_account, v_other, 'FD-JKLM', 'Outro Contato', 'Outra SA', 'outro@test', '11988880002');

  INSERT INTO lead_simulation_expenses (
    simulation_id, position, category, supplier, renewal, periodicity, value_cents
  ) VALUES
    (v_sim1, 0, 'Frota', 'Porto', 'Não sei', 'Mensal', 100000),
    (v_sim2, 0, 'Cyber', 'Outra', 'Não sei', 'Anual', 50000),
    (v_kept, 0, 'Frota', 'Porto', 'Não sei', 'Mensal', 1000);

  DELETE FROM contacts WHERE id = v_contact;

  IF EXISTS (SELECT 1 FROM contacts WHERE id = v_contact) THEN
    RAISE EXCEPTION 'the contact row is still there';
  END IF;

  SELECT COUNT(*) INTO v_null_count
  FROM lead_simulations
  WHERE id IN (v_sim1, v_sim2)
    AND contact_id IS NULL;
  IF v_null_count IS DISTINCT FROM 2 THEN
    RAISE EXCEPTION 'expected 2 simulations with null contact_id, got %', v_null_count;
  END IF;

  SELECT COUNT(*) INTO v_expense_count
  FROM lead_simulation_expenses
  WHERE simulation_id IN (v_sim1, v_sim2)
    AND (
      (simulation_id = v_sim1 AND value_cents = 100000)
      OR (simulation_id = v_sim2 AND value_cents = 50000)
    );
  IF v_expense_count IS DISTINCT FROM 2 THEN
    RAISE EXCEPTION 'expenses did not survive the contact delete, count %', v_expense_count;
  END IF;

  SELECT contact_name, total_cents INTO v_name, v_total
  FROM lead_simulation_summaries
  WHERE id = v_sim1
    AND contact_id IS NULL;
  IF v_name IS DISTINCT FROM 'Marina Dias' OR v_total IS DISTINCT FROM 1200000 THEN
    RAISE EXCEPTION 'view lost the deleted-contact simulation: name % total %', v_name, v_total;
  END IF;

  SELECT contact_name, total_cents INTO v_name, v_total
  FROM lead_simulation_summaries
  WHERE id = v_sim2
    AND contact_id IS NULL;
  IF v_name IS DISTINCT FROM 'Marina Dias' OR v_total IS DISTINCT FROM 50000 THEN
    RAISE EXCEPTION 'view lost the second deleted-contact simulation: name % total %', v_name, v_total;
  END IF;

  SELECT contact_id INTO v_kept_contact
  FROM lead_simulations
  WHERE id = v_kept;
  IF v_kept_contact IS DISTINCT FROM v_other THEN
    RAISE EXCEPTION 'a simulation of another contact changed: %', v_kept_contact;
  END IF;

  RAISE NOTICE 'lead simulation survives contact delete';
END;
$$;

ROLLBACK;
