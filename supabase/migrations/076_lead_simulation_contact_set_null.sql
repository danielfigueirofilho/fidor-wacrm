-- ============================================================
-- 076_lead_simulation_contact_set_null.sql
--
-- lead_simulations.contact_id was NOT NULL ON DELETE CASCADE (070).
-- Deleting a contact wiped the simulation and its expenses, even
-- though the row already stores contact_name, company, email and
-- phone. Same fix as deals.contact_id in 004: the column is nullable
-- and the foreign key is ON DELETE SET NULL. A new simulation still
-- inserts a real contact_id; this only keeps history after a delete.
--
-- Idempotent — safe to run multiple times.
-- ============================================================

ALTER TABLE lead_simulations
  ALTER COLUMN contact_id DROP NOT NULL;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'lead_simulations_contact_id_fkey'
      AND conrelid = 'lead_simulations'::regclass
  ) THEN
    ALTER TABLE lead_simulations
      DROP CONSTRAINT lead_simulations_contact_id_fkey;
  END IF;
END $$;

ALTER TABLE lead_simulations
  ADD CONSTRAINT lead_simulations_contact_id_fkey
    FOREIGN KEY (contact_id) REFERENCES contacts(id)
    ON DELETE SET NULL;
