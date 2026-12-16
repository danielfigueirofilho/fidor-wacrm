-- ============================================================
-- 077_signup_requires_invite.sql
--
-- A new auth.users row is refused unless this database has no
-- profile yet (the first owner of a fresh install) or the signup
-- metadata carries a plaintext invitation token that still matches
-- an invitation: the row exists, accepted_at is null, and
-- expires_at is in the future.
--
-- /signup sends the token as raw_user_meta_data.invite_token. The
-- hash is SHA-256 hex, the same digest hashInviteToken stores in
-- account_invitations.token_hash. This check does not set
-- accepted_at. redeem_invitation still consumes the invite.
--
-- The plaintext is removed from the row before it is stored.
-- handle_new_user (017) swallows every exception and returns NEW,
-- so raising there would create the user anyway. A BEFORE INSERT
-- trigger aborts the statement first, and that function never runs.
--
-- Idempotent — safe to run multiple times.
-- ============================================================

CREATE OR REPLACE FUNCTION public.require_signup_invite()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_token TEXT;
  v_hash TEXT;
BEGIN
  v_token := NULLIF(btrim(NEW.raw_user_meta_data->>'invite_token'), '');

  IF EXISTS (SELECT 1 FROM public.profiles) THEN
    IF v_token IS NULL THEN
      RAISE EXCEPTION 'signup requires a valid invitation'
        USING ERRCODE = '42501';
    END IF;

    v_hash := encode(extensions.digest(v_token, 'sha256'), 'hex');

    IF NOT EXISTS (
      SELECT 1
      FROM public.account_invitations
      WHERE token_hash = v_hash
        AND accepted_at IS NULL
        AND expires_at > NOW()
    ) THEN
      RAISE EXCEPTION 'signup requires a valid invitation'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  IF NEW.raw_user_meta_data IS NOT NULL THEN
    NEW.raw_user_meta_data := NEW.raw_user_meta_data - 'invite_token';
  END IF;

  RETURN NEW;
END;
$$;

ALTER FUNCTION public.require_signup_invite() OWNER TO postgres;

DROP TRIGGER IF EXISTS signup_requires_invite ON auth.users;
CREATE TRIGGER signup_requires_invite
  BEFORE INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.require_signup_invite();
