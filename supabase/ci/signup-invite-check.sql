-- Cadastro só entra com convite válido (migração 077). A 078 também
-- tira invite_token de um UPDATE que regrava o metadata. Desfaz tudo.
-- Roda depois das migrações, como postgres:
--   docker exec -i supabase_db_wacrm psql -U postgres -d postgres -v ON_ERROR_STOP=1 < supabase/ci/signup-invite-check.sql
--
-- O hash de "invite-token-abc" é o mesmo fixture de
-- src/lib/auth/invitations.test.ts. O cadastro manda o token em
-- raw_user_meta_data.invite_token; quem consome o convite continua
-- sendo redeem_invitation.
BEGIN;

CREATE FUNCTION pg_temp.expect_signup_refused(p_id UUID, p_email TEXT, p_meta JSONB)
RETURNS VOID
LANGUAGE plpgsql
AS $$
DECLARE
  v_before INTEGER;
  v_after INTEGER;
BEGIN
  SELECT COUNT(*) INTO v_before FROM auth.users;
  BEGIN
    INSERT INTO auth.users (id, email, raw_user_meta_data)
    VALUES (p_id, p_email, p_meta);
    RAISE EXCEPTION 'signup for % was accepted', p_email;
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
  SELECT COUNT(*) INTO v_after FROM auth.users;
  IF v_after IS DISTINCT FROM v_before
     OR EXISTS (SELECT 1 FROM auth.users WHERE id = p_id) THEN
    RAISE EXCEPTION 'refused signup still created %', p_email;
  END IF;
END;
$$;

DO $$
DECLARE
  v_had_profiles BOOLEAN;
  v_account UUID;
  v_first UUID := '07700000-0000-4000-8000-000000000001';
  v_ok UUID := '07700000-0000-4000-8000-000000000020';
  v_valid_hash TEXT := encode(extensions.digest('invite-token-abc', 'sha256'), 'hex');
  v_expired_hash TEXT := encode(extensions.digest('expired-token', 'sha256'), 'hex');
  v_used_hash TEXT := encode(extensions.digest('used-token', 'sha256'), 'hex');
  v_joined UUID;
  v_role TEXT;
  v_accepted TIMESTAMPTZ;
  v_accepted_by UUID;
BEGIN
  IF v_valid_hash IS DISTINCT FROM
     '51481b404112f61a4e1171ff116d52068c429737863181bef089df7cb607352f' THEN
    RAISE EXCEPTION 'sha256 of invite-token-abc is %, not the application fixture', v_valid_hash;
  END IF;

  v_had_profiles := EXISTS (SELECT 1 FROM public.profiles);

  IF NOT v_had_profiles THEN
    INSERT INTO auth.users (id, email)
    VALUES (v_first, 'first@signup-invite.ci');
    SELECT account_id INTO v_account
    FROM public.profiles
    WHERE user_id = v_first;
    IF v_account IS NULL THEN
      RAISE EXCEPTION 'first signup did not create a profile';
    END IF;
  ELSE
    PERFORM pg_temp.expect_signup_refused(
      v_first,
      'first@signup-invite.ci',
      NULL
    );
    SELECT id INTO v_account FROM public.accounts LIMIT 1;
    IF v_account IS NULL THEN
      RAISE EXCEPTION 'database has profiles but no account';
    END IF;
  END IF;

  INSERT INTO public.account_invitations (account_id, token_hash, role, expires_at)
  VALUES
    (v_account, v_valid_hash, 'agent', NOW() + INTERVAL '7 days'),
    (v_account, v_expired_hash, 'agent', NOW() - INTERVAL '1 day'),
    (v_account, v_used_hash, 'agent', NOW() + INTERVAL '7 days');

  UPDATE public.account_invitations
  SET accepted_at = NOW()
  WHERE token_hash = v_used_hash;

  PERFORM pg_temp.expect_signup_refused(
    '07700000-0000-4000-8000-000000000010',
    'missing@signup-invite.ci',
    NULL
  );
  PERFORM pg_temp.expect_signup_refused(
    '07700000-0000-4000-8000-000000000011',
    'unknown@signup-invite.ci',
    jsonb_build_object('invite_token', 'not-a-real-token')
  );
  PERFORM pg_temp.expect_signup_refused(
    '07700000-0000-4000-8000-000000000012',
    'expired@signup-invite.ci',
    jsonb_build_object('invite_token', 'expired-token')
  );
  PERFORM pg_temp.expect_signup_refused(
    '07700000-0000-4000-8000-000000000013',
    'used@signup-invite.ci',
    jsonb_build_object('invite_token', 'used-token')
  );

  INSERT INTO auth.users (id, email, raw_user_meta_data)
  VALUES (
    v_ok,
    'valid@signup-invite.ci',
    jsonb_build_object('invite_token', 'invite-token-abc', 'full_name', 'Convidada')
  );

  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE user_id = v_ok AND account_role = 'owner' AND account_id <> v_account
  ) THEN
    RAISE EXCEPTION 'valid invite did not create a personal owner profile';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM auth.users
    WHERE id = v_ok
      AND raw_user_meta_data->>'full_name' = 'Convidada'
      AND NOT (raw_user_meta_data ? 'invite_token')
  ) THEN
    RAISE EXCEPTION 'signup metadata lost the name or kept the invitation token';
  END IF;

  -- GoTrue rewrites raw_user_meta_data on the login that follows signup
  -- (and again when the email is confirmed). The token must not stick,
  -- and a token that would not pass the INSERT check must not abort
  -- the update.
  UPDATE auth.users
  SET raw_user_meta_data = jsonb_build_object(
    'invite_token', 'invite-token-abc',
    'full_name', 'Convidada'
  )
  WHERE id = v_ok;

  IF NOT EXISTS (
    SELECT 1 FROM auth.users
    WHERE id = v_ok
      AND raw_user_meta_data->>'full_name' = 'Convidada'
      AND NOT (raw_user_meta_data ? 'invite_token')
  ) THEN
    RAISE EXCEPTION 'update rewrote the invitation token into the user';
  END IF;

  UPDATE auth.users
  SET raw_user_meta_data = jsonb_build_object(
    'invite_token', 'not-a-real-token',
    'full_name', 'Convidada'
  )
  WHERE id = v_ok;

  IF NOT EXISTS (
    SELECT 1 FROM auth.users
    WHERE id = v_ok
      AND raw_user_meta_data->>'full_name' = 'Convidada'
      AND NOT (raw_user_meta_data ? 'invite_token')
  ) THEN
    RAISE EXCEPTION 'update kept the invitation token or refused a stale one';
  END IF;

  SELECT accepted_at, accepted_by_user_id
  INTO v_accepted, v_accepted_by
  FROM public.account_invitations
  WHERE token_hash = v_valid_hash;

  IF v_accepted IS NOT NULL OR v_accepted_by IS NOT NULL THEN
    RAISE EXCEPTION 'signup consumed the invitation';
  END IF;

  PERFORM set_config(
    'request.jwt.claims',
    json_build_object('sub', v_ok, 'role', 'authenticated')::text,
    true
  );

  v_joined := public.redeem_invitation(v_valid_hash);

  IF v_joined IS DISTINCT FROM v_account THEN
    RAISE EXCEPTION 'redeem joined % instead of the inviting account', v_joined;
  END IF;

  SELECT account_role, account_id INTO v_role, v_joined
  FROM public.profiles
  WHERE user_id = v_ok;

  IF v_role IS DISTINCT FROM 'agent' OR v_joined IS DISTINCT FROM v_account THEN
    RAISE EXCEPTION 'redeem left role % on account %', v_role, v_joined;
  END IF;

  SELECT accepted_at, accepted_by_user_id
  INTO v_accepted, v_accepted_by
  FROM public.account_invitations
  WHERE token_hash = v_valid_hash;

  IF v_accepted IS NULL OR v_accepted_by IS DISTINCT FROM v_ok THEN
    RAISE EXCEPTION 'redeem did not accept the invitation';
  END IF;

  PERFORM set_config('ci.signup_had_profiles', CASE WHEN v_had_profiles THEN '1' ELSE '0' END, true);
END;
$$;

-- Banco que já tinha perfil: apaga os perfis só até o savepoint e
-- prova que o primeiro cadastro, sem token, passa. auth.users antigo
-- continua lá — a exceção é "nenhum perfil", não "nenhum usuário".
SAVEPOINT prove_first_user;

DELETE FROM public.profiles;

INSERT INTO auth.users (id, email)
VALUES ('07700000-0000-4000-8000-000000000099', 'bootstrap@signup-invite.ci');

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE user_id = '07700000-0000-4000-8000-000000000099'
      AND account_role = 'owner'
  ) THEN
    RAISE EXCEPTION 'signup with no profiles was refused';
  END IF;
END;
$$;

ROLLBACK TO SAVEPOINT prove_first_user;

ROLLBACK;
