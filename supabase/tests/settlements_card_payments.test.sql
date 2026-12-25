\ir fixtures.sql

-- Acertos e pagamentos de fatura só podem apontar para pessoas e cartões do próprio casal.
SELECT login('c');
INSERT INTO cards (owner_id, couple_id, name, card_type, closing_day, due_day)
VALUES (person('c'), get_my_couple_id(), 'Cartao C', 'Meu Cartão', 5, 10);

SELECT login('a');
INSERT INTO cards (owner_id, couple_id, name, card_type, closing_day, due_day)
VALUES (person('a'), get_my_couple_id(), 'Cartao A', 'Meu Cartão', 5, 10);

RESET ROLE;
SELECT set_config('test.card_c', (SELECT id::text FROM public.cards WHERE name = 'Cartao C'), false);
SET ROLE authenticated;

SELECT login('a');
DO $$
BEGIN
  BEGIN
    INSERT INTO settlements (couple_id, month, amount, payer_id, receiver_id)
    VALUES (get_my_couple_id(), '2026-12-01', 100, person('a'), person('c'));
    ASSERT false, 'A não deveria registrar acerto com C, que é de outro casal';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  BEGIN
    INSERT INTO settlements (couple_id, month, amount, payer_id, receiver_id)
    VALUES (get_my_couple_id(), '2026-12-01', 100, person('c'), person('b'));
    ASSERT false, 'A não deveria registrar C como quem pagou';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  BEGIN
    INSERT INTO card_payments (card_id, couple_id, billing_month, amount)
    VALUES (current_setting('test.card_c')::uuid, get_my_couple_id(), '2026-12-01', 50);
    ASSERT false, 'A não deveria pagar fatura do cartão de outro casal';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  -- O caminho normal continua funcionando.
  INSERT INTO settlements (couple_id, month, amount, payer_id, receiver_id)
  VALUES (get_my_couple_id(), '2026-12-01', 100, person('a'), person('b'));
  INSERT INTO card_payments (card_id, couple_id, billing_month, amount)
  SELECT id, get_my_couple_id(), '2026-12-01', 50 FROM cards WHERE name = 'Cartao A';
END $$;

-- B vê o acerto e o pagamento do casal; C não vê nada.
SELECT login('b');
DO $$
BEGIN
  ASSERT (SELECT count(*) FROM settlements) = 1, 'B deveria ver o acerto do casal';
  ASSERT (SELECT count(*) FROM card_payments) = 1, 'B deveria ver o pagamento do casal';
END $$;

SELECT login('c');
DO $$
DECLARE v_rows int;
BEGIN
  ASSERT (SELECT count(*) FROM settlements) = 0, 'C não deveria ver acertos de A e B';
  ASSERT (SELECT count(*) FROM card_payments) = 0, 'C não deveria ver pagamentos de A e B';
  DELETE FROM settlements;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  ASSERT v_rows = 0, 'C não deveria apagar acertos de A e B';
END $$;
RESET ROLE;
