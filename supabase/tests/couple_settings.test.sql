\ir fixtures.sql

-- O código é trocado quando o convite é usado; guarda o atual.
SELECT login('a');
SELECT set_config('test.invite', get_my_invite_code(), false);

SELECT login('b');
DO $$
DECLARE v_rows int;
BEGIN
  UPDATE couples SET settings = '{"incomes":{"a":6000}}' WHERE id = get_my_couple_id();
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  ASSERT v_rows = 1, 'B deveria alterar settings do próprio casal, linhas: ' || v_rows;

  BEGIN
    UPDATE couples SET invite_code = 'TROCADO' WHERE id = get_my_couple_id();
    ASSERT false, 'B não deveria alterar invite_code';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    UPDATE couples SET name = 'Outro' WHERE id = get_my_couple_id();
    ASSERT false, 'B não deveria alterar name';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    INSERT INTO couples (name, invite_code) VALUES ('Falso', 'FALSO');
    ASSERT false, 'B não deveria inserir casal diretamente';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;

SELECT login('a');
DO $$
BEGIN
  ASSERT (SELECT settings->'incomes'->>'a' FROM couples WHERE id = get_my_couple_id()) = '6000',
    'A deveria ler a renda salva por B';
  ASSERT get_my_invite_code() = current_setting('test.invite'), 'convite deveria continuar igual';
END $$;

SELECT login('c');
DO $$
DECLARE v_rows int;
BEGIN
  ASSERT (SELECT count(*) FROM couples WHERE id = current_setting('test.couple')::uuid) = 0,
    'C não deveria ver o casal de A';
  UPDATE couples SET settings = '{}' WHERE id = current_setting('test.couple')::uuid;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  ASSERT v_rows = 0, 'C não deveria alterar o casal de A';
END $$;
