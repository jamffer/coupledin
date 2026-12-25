\ir fixtures.sql

SELECT login('c');
SELECT set_config('test.couple_c', get_my_couple_id()::text, false);

-- As políticas antigas por dono (de credit_cards) não podem continuar somando por OR.
RESET ROLE;
DO $$
BEGIN
  ASSERT NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'cards'
      AND policyname IN ('Users can manage their own credit cards', 'Users can view partner''s credit cards')
  ), 'cards ainda tem a política antiga por dono';
END $$;
SET ROLE authenticated;

SELECT login('a');
DO $$
BEGIN
  BEGIN
    INSERT INTO cards (owner_id, couple_id, name, card_type, closing_day, due_day)
    VALUES (person('a'), current_setting('test.couple_c')::uuid, 'Intruso', 'Meu Cartão', 5, 10);
    ASSERT false, 'A não deveria gravar cartão no casal de C';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  BEGIN
    INSERT INTO cards (owner_id, couple_id, name, card_type, closing_day, due_day)
    VALUES (person('a'), NULL, 'Sem casal', 'Meu Cartão', 5, 10);
    ASSERT false, 'A não deveria gravar cartão sem casal';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  INSERT INTO cards (owner_id, couple_id, name, card_type, closing_day, due_day)
  VALUES (person('a'), get_my_couple_id(), 'Nubank', 'Meu Cartão', 5, 10);
END $$;

-- A, dona do cartão, não consegue mudá-lo para o casal de C.
DO $$
BEGIN
  BEGIN
    UPDATE cards SET couple_id = current_setting('test.couple_c')::uuid WHERE name = 'Nubank';
    ASSERT false, 'A não deveria mover o cartão para o casal de C';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;

-- B vê e edita o cartão do casal; C não vê nem mexe.
SELECT login('b');
DO $$
DECLARE v_rows int;
BEGIN
  ASSERT (SELECT count(*) FROM cards WHERE name = 'Nubank') = 1, 'B deveria ver o cartão do casal';
  UPDATE cards SET limit_amount = 5000 WHERE name = 'Nubank';
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  ASSERT v_rows = 1, 'B deveria editar o cartão do casal';
END $$;

SELECT login('c');
DO $$
DECLARE v_rows int;
BEGIN
  ASSERT (SELECT count(*) FROM cards) = 0, 'C não deveria ver cartões de A e B';
  UPDATE cards SET limit_amount = 1 WHERE name = 'Nubank';
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  ASSERT v_rows = 0, 'C não deveria editar o cartão de A e B';
  DELETE FROM cards WHERE name = 'Nubank';
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  ASSERT v_rows = 0, 'C não deveria apagar o cartão de A e B';
END $$;

-- Sem login, nada aparece.
RESET ROLE;
SET ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', false);
DO $$
DECLARE v_count int;
BEGIN
  BEGIN
    SELECT count(*) INTO v_count FROM public.cards;
    ASSERT v_count = 0, 'anon não deveria ver cartões, viu ' || v_count;
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;
RESET ROLE;
