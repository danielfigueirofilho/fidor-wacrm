-- ============================================================
-- 078_strip_invite_token_on_user_update.sql
--
-- Migration 077 removes invite_token on BEFORE INSERT only. GoTrue
-- then UPDATEs auth.users (immediate sign-in, and email confirmation
-- in production) and writes the original metadata back, plaintext
-- token included. This trigger strips that key on every UPDATE and
-- does not validate the invitation: a later login must not be
-- refused because the token was already used or has expired.
--
-- Rows created before this migration are cleaned in the same pass.
-- Idempotent — safe to run multiple times.
-- ============================================================

CREATE OR REPLACE FUNCTION public.strip_signup_invite_token()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.raw_user_meta_data IS NOT NULL THEN
    NEW.raw_user_meta_data := NEW.raw_user_meta_data - 'invite_token';
  END IF;

  RETURN NEW;
END;
$$;

ALTER FUNCTION public.strip_signup_invite_token() OWNER TO postgres;

DROP TRIGGER IF EXISTS signup_strips_invite_token ON auth.users;
CREATE TRIGGER signup_strips_invite_token
  BEFORE UPDATE ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.strip_signup_invite_token();

UPDATE auth.users
SET raw_user_meta_data = raw_user_meta_data - 'invite_token'
WHERE raw_user_meta_data ? 'invite_token';
