\ir fixtures.sql

RESET ROLE;
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-00000000000d', 'd@example.com'),
  ('00000000-0000-0000-0000-00000000000e', 'e@example.com');

-- A trava contra corrida: a linha do casal é bloqueada antes de contar os membros.
DO $$
BEGIN
  ASSERT (SELECT prosrc FROM pg_proc WHERE proname = 'join_couple_with_invite')
    ~* 'from\s+public\.couples[^;]*for\s+update',
    'join_couple_with_invite deveria travar o casal (FOR UPDATE) antes de contar';
END $$;
SET ROLE authenticated;

SELECT login('d');
SELECT create_couple('D');
SELECT set_config('test.couple_d', get_my_couple_id()::text, false);
SELECT set_config('test.invite_d', get_my_invite_code(), false);

-- C já tem espaço: recebe ALREADY_IN_COUPLE, e o espaço de D continua com 1 pessoa.
SELECT login('c');
DO $$
BEGIN
  BEGIN
    PERFORM join_couple_with_invite(current_setting('test.invite_d'));
    ASSERT false, 'C já tem espaço e não deveria entrar no de D';
  EXCEPTION WHEN raise_exception THEN
    ASSERT SQLERRM = 'ALREADY_IN_COUPLE', 'erro esperado ALREADY_IN_COUPLE, veio: ' || SQLERRM;
  END;
END $$;

RESET ROLE;
DO $$
BEGIN
  ASSERT (SELECT count(*) FROM profiles WHERE couple_id = current_setting('test.couple_d')::uuid) = 1,
    'o espaço de D deveria continuar só com D';
END $$;
SET ROLE authenticated;

-- E entra; o convite troca para um código novo de 8 caracteres.
SELECT login('e');
SELECT join_couple_with_invite(lower(current_setting('test.invite_d')));
DO $$
DECLARE v_code text;
BEGIN
  ASSERT get_my_couple_id() = current_setting('test.couple_d')::uuid, 'E deveria entrar no espaço de D';
  v_code := get_my_invite_code();
  ASSERT v_code <> current_setting('test.invite_d'), 'o convite deveria trocar depois do uso';
  ASSERT length(v_code) = 8, 'o novo convite deveria ter 8 caracteres, tem ' || length(v_code);
END $$;

-- Entrar de novo no próprio espaço não quebra nem duplica.
SELECT login('a');
DO $$
BEGIN
  BEGIN
    PERFORM join_couple_with_invite(get_my_invite_code());
  EXCEPTION WHEN raise_exception THEN
    ASSERT SQLERRM = 'ALREADY_IN_COUPLE', 'erro esperado ALREADY_IN_COUPLE, veio: ' || SQLERRM;
  END;
END $$;
