\ir fixtures.sql

-- Fechamento nos dias 29, 30 ou 31 em meses curtos: o dia de fechamento vale
-- como o último dia do mês (mesma regra do app e do Combinado).
SELECT login('a');
DO $$
DECLARE
  v_card30 uuid;
  v_card31 uuid;
  v_card10 uuid;
  v_batch uuid;
  v_confirmed int;
BEGIN
  INSERT INTO cards (owner_id, couple_id, name, card_type, closing_day, due_day)
  VALUES (person('a'), get_my_couple_id(), 'Fecha 30', 'Meu Cartão', 30, 10) RETURNING id INTO v_card30;
  INSERT INTO cards (owner_id, couple_id, name, card_type, closing_day, due_day)
  VALUES (person('a'), get_my_couple_id(), 'Fecha 31', 'Meu Cartão', 31, 10) RETURNING id INTO v_card31;
  INSERT INTO cards (owner_id, couple_id, name, card_type, closing_day, due_day)
  VALUES (person('a'), get_my_couple_id(), 'Fecha 10', 'Meu Cartão', 10, 20) RETURNING id INTO v_card10;

  INSERT INTO import_batches (couple_id, file_name, target, card_id)
  VALUES (get_my_couple_id(), 'fatura.csv', 'card', v_card30) RETURNING id INTO v_batch;

  INSERT INTO import_items (couple_id, batch_id, external_id, date, description, amount, target, card_id, responsible_id)
  VALUES
    (get_my_couple_id(), v_batch, 'fev-28-c30', '2026-02-28', 'Fev 28 fecha 30', -10, 'card', v_card30, person('a')),
    (get_my_couple_id(), v_batch, 'fev-27-c30', '2026-02-27', 'Fev 27 fecha 30', -10, 'card', v_card30, person('a')),
    (get_my_couple_id(), v_batch, 'abr-30-c31', '2026-04-30', 'Abr 30 fecha 31', -10, 'card', v_card31, person('a')),
    (get_my_couple_id(), v_batch, 'mai-30-c31', '2026-05-30', 'Mai 30 fecha 31', -10, 'card', v_card31, person('a')),
    (get_my_couple_id(), v_batch, 'jan-10-c10', '2026-01-10', 'Jan 10 fecha 10', -10, 'card', v_card10, person('a')),
    (get_my_couple_id(), v_batch, 'jan-09-c10', '2026-01-09', 'Jan 09 fecha 10', -10, 'card', v_card10, person('a'));

  SELECT confirm_import_items(jsonb_agg(jsonb_build_object('id', id, 'type', 'Crédito')))
    INTO v_confirmed FROM import_items;
  ASSERT v_confirmed = 6, 'deveria confirmar 6 itens, confirmou ' || v_confirmed;

  ASSERT (SELECT billing_date FROM transactions WHERE description = 'Fev 28 fecha 30') = '2026-03-01',
    'compra em 28/02 num cartão que fecha dia 30 vai para a fatura de março';
  ASSERT (SELECT billing_date FROM transactions WHERE description = 'Fev 27 fecha 30') = '2026-02-01',
    'compra em 27/02 num cartão que fecha dia 30 fica em fevereiro';
  ASSERT (SELECT billing_date FROM transactions WHERE description = 'Abr 30 fecha 31') = '2026-05-01',
    'compra em 30/04 num cartão que fecha dia 31 vai para maio';
  ASSERT (SELECT billing_date FROM transactions WHERE description = 'Mai 30 fecha 31') = '2026-05-01',
    'compra em 30/05 num cartão que fecha dia 31 fica em maio';
  ASSERT (SELECT billing_date FROM transactions WHERE description = 'Jan 10 fecha 10') = '2026-02-01',
    'compra no dia do fechamento continua indo para a fatura seguinte';
  ASSERT (SELECT billing_date FROM transactions WHERE description = 'Jan 09 fecha 10') = '2026-01-01',
    'compra antes do fechamento continua no mês';
END $$;

-- Outro casal não confirma nem vê os itens de A e B.
SELECT login('c');
DO $$
DECLARE v_confirmed int;
BEGIN
  ASSERT (SELECT count(*) FROM import_items) = 0, 'C não deveria ver itens de A e B';
  SELECT confirm_import_items(jsonb_build_array(jsonb_build_object('id', gen_random_uuid(), 'type', 'Crédito')))
    INTO v_confirmed;
  ASSERT v_confirmed = 0, 'C não deveria confirmar nada';
  ASSERT (SELECT count(*) FROM transactions) = 0, 'C não deveria ver lançamentos de A e B';
END $$;
RESET ROLE;
