-- join_couple_with_invite:
-- 1. Trava a linha do casal (FOR UPDATE) antes de contar os membros: duas entradas ao mesmo
--    tempo não colocam 3 pessoas no espaço.
-- 2. Quem já tem espaço recebe ALREADY_IN_COUPLE (o app explica em português), em vez do erro
--    em inglês do gatilho prevent_couple_id_change.
-- 3. O convite novo volta a ter 8 caracteres, sorteados por gen_random_uuid.

CREATE OR REPLACE FUNCTION public.join_couple_with_invite(_invite_code text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public
AS $function$
DECLARE
  v_couple_id uuid;
  v_user uuid := auth.uid();
  v_member_count int;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'USER_NOT_AUTHENTICATED';
  END IF;

  SELECT id INTO v_couple_id
  FROM public.couples
  WHERE upper(invite_code) = upper(_invite_code)
  FOR UPDATE;

  IF v_couple_id IS NULL THEN
    RAISE EXCEPTION 'INVITE_CODE_NOT_FOUND';
  END IF;

  IF EXISTS (SELECT 1 FROM public.profiles WHERE id = v_user AND couple_id IS NOT NULL) THEN
    RAISE EXCEPTION 'ALREADY_IN_COUPLE';
  END IF;

  SELECT count(*) INTO v_member_count FROM public.profiles WHERE couple_id = v_couple_id;
  IF v_member_count >= 2 THEN
    RAISE EXCEPTION 'COUPLE_SPACE_FULL';
  END IF;

  UPDATE public.profiles
  SET couple_id = v_couple_id, updated_at = now()
  WHERE id = v_user;

  UPDATE public.couples
  SET invite_code = upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)), updated_at = now()
  WHERE id = v_couple_id;

  RETURN v_couple_id;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.join_couple_with_invite(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.join_couple_with_invite(text) TO authenticated;
