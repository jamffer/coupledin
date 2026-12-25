\ir fixtures.sql

-- Lançamentos da Pluggy entram na fila Revisar: nada conta antes da aprovação, a origem
-- fica "open_finance", e compra de cartão do banco só confirma ligada a um cartão do app.
RESET ROLE;
CREATE FUNCTION public.expect_error(p_sql text, p_msg text) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE v_passed boolean := false;
BEGIN
  BEGIN
    EXECUTE p_sql;
    v_passed := true;
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM <> p_msg THEN
      RAISE EXCEPTION 'esperava "%", veio "%" em: %', p_msg, SQLERRM, p_sql;
    END IF;
  END;
  IF v_passed THEN RAISE EXCEPTION 'esperava "%", mas passou: %', p_msg, p_sql; END IF;
END $$;
GRANT EXECUTE ON FUNCTION public.expect_error(text, text) TO anon, authenticated;

-- O servidor grava conexão, contas e a fila (como faz a sincronização).
SET ROLE service_role;
INSERT INTO public.pluggy_items (couple_id, connected_by, item_id, connector_name, status)
VALUES
  (current_setting('test.couple')::uuid, person('a'), 'item-ab', 'Banco A', 'UPDATED'),
  ((SELECT couple_id FROM public.profiles WHERE id = person('c')), person('c'), 'item-c',
   'Banco C', 'UPDATED');
INSERT INTO public.pluggy_accounts (couple_id, item_id, account_id, owner_id, type, subtype, name, balance)
VALUES
  (current_setting('test.couple')::uuid, 'item-ab', 'card-ab', person('a'), 'CREDIT',
   'CREDIT_CARD', 'Cartão do banco', 0),
  (current_setting('test.couple')::uuid, 'item-ab', 'bank-ab', person('a'), 'BANK',
   'CHECKING_ACCOUNT', 'Conta do banco', 0),
  ((SELECT couple_id FROM public.profiles WHERE id = person('c')), 'item-c', 'card-c', person('c'),
   'CREDIT', 'CREDIT_CARD', 'Cartão C', 0);

WITH b AS (
  INSERT INTO public.import_batches (couple_id, created_by, file_name, target)
  VALUES (current_setting('test.couple')::uuid, person('a'), 'Open Finance: Banco A', 'account')
  RETURNING id
)
INSERT INTO public.import_items
  (couple_id, batch_id, external_id, date, description, amount, target, responsible_id,
   pluggy_account_id, hint)
SELECT current_setting('test.couple')::uuid, b.id, x.ext, x.d::date, x.descr, x.amt, x.target,
       person('a'), x.acc, x.hint
FROM b, (VALUES
  ('pluggy:tx-compra', '2026-12-26', 'Mercado', -100.00, 'card', 'card-ab', NULL),
  ('pluggy:tx-pix', '2026-12-20', 'Padaria', -12.50, 'account', 'bank-ab', NULL),
  ('pluggy:tx-fatura', '2026-12-10', 'Pagamento fatura', -800.00, 'account', 'bank-ab', 'bill_payment')
) AS x(ext, d, descr, amt, target, acc, hint);

-- A dica só aceita os valores conhecidos.
SELECT expect_error(
  $q$UPDATE public.import_items SET hint = 'qualquer' WHERE external_id = 'pluggy:tx-pix'$q$,
  'new row for relation "import_items" violates check constraint "import_items_hint_check"');

-- Nada conta antes da aprovação.
SELECT login('b');
SET ROLE authenticated;
DO $$
BEGIN
  ASSERT (SELECT count(*) FROM transactions) = 0, 'nada vira lançamento antes de aprovar';
  ASSERT (SELECT count(*) FROM import_items WHERE status = 'pending') = 3,
    'B vê os 3 itens pendentes do casal';
END $$;

-- Compra de cartão do banco sem cartão ligado no app não confirma (o mês da fatura sairia errado).
SELECT expect_error(
  $q$SELECT confirm_import_items(jsonb_build_array(jsonb_build_object(
      'id', (SELECT id FROM import_items WHERE external_id = 'pluggy:tx-compra'),
      'type', 'Crédito')))$q$,
  'Ligue o cartão do banco a um cartão do app antes de confirmar.');

-- O casal cria o cartão do app e liga ao cartão do banco.
DO $$
DECLARE v_card uuid;
BEGIN
  INSERT INTO cards (owner_id, couple_id, name, card_type, closing_day, due_day)
  VALUES (person('a'), get_my_couple_id(), 'Cartão A', 'Meu Cartão', 25, 5) RETURNING id INTO v_card;
  PERFORM link_pluggy_card((SELECT id FROM pluggy_accounts WHERE account_id = 'card-ab'), v_card);
  ASSERT (SELECT card_id FROM pluggy_accounts WHERE account_id = 'card-ab') = v_card,
    'a conta do banco fica ligada ao cartão';
  ASSERT (SELECT card_id FROM import_items WHERE external_id = 'pluggy:tx-compra') = v_card,
    'os itens pendentes do cartão do banco recebem o cartão do app';
END $$;

-- Conta corrente não liga a cartão.
SELECT expect_error(
  $q$SELECT link_pluggy_card((SELECT id FROM pluggy_accounts WHERE account_id = 'bank-ab'),
                             (SELECT id FROM cards LIMIT 1))$q$,
  'Só um cartão de crédito do banco pode ser ligado a um cartão do app.');

-- Entrada no cartão (pagamento da fatura ou estorno) não vira lançamento, venha do banco ou de
-- extrato: confirmar contaria a fatura duas vezes (R10) ou o estorno como compra (R11).
RESET ROLE;
SET ROLE service_role;
WITH b AS (
  INSERT INTO public.import_batches (couple_id, created_by, file_name, target)
  VALUES (current_setting('test.couple')::uuid, person('a'), 'Entradas no cartão', 'card')
  RETURNING id
)
INSERT INTO public.import_items
  (couple_id, batch_id, external_id, date, description, amount, target, responsible_id,
   card_id, pluggy_account_id, hint)
SELECT current_setting('test.couple')::uuid, b.id, x.ext, '2026-12-15', x.descr, x.amt, 'card',
       person('a'), (SELECT card_id FROM public.pluggy_accounts WHERE account_id = 'card-ab'),
       x.acc, x.hint
FROM b, (VALUES
  ('pluggy:tx-pagto', 'PAGTO RECEBIDO', 800.00, 'card-ab', 'bill_payment'),
  ('pluggy:tx-estorno', 'Estorno loja', 50.00, 'card-ab', NULL),
  ('arquivo:estorno', 'Estorno loja', 50.00, NULL, NULL)
) AS x(ext, descr, amt, acc, hint);
SELECT login('b');
SET ROLE authenticated;
SELECT expect_error(
  format($q$SELECT confirm_import_items(jsonb_build_array(jsonb_build_object(
      'id', (SELECT id FROM import_items WHERE external_id = %L), 'type', %L)))$q$, x.ext, x.t),
  'Pagamento de fatura ou estorno no cartão não vira lançamento: ignore na fila.')
FROM (VALUES
  ('pluggy:tx-pagto', 'Crédito'), ('pluggy:tx-pagto', 'Débito'), ('pluggy:tx-pagto', 'Entrada'),
  ('pluggy:tx-estorno', 'Crédito'), ('arquivo:estorno', 'Crédito'), ('arquivo:estorno', 'Entrada')
) AS x(ext, t);
DO $$
BEGIN
  ASSERT (SELECT count(*) FROM transactions) = 0, 'nenhuma entrada no cartão virou lançamento';
  ASSERT (SELECT count(*) FROM import_items WHERE target = 'card' AND amount > 0
          AND status = 'pending') = 3, 'as entradas continuam na fila para ignorar';
END $$;

-- Confirmar: origem open_finance, sinal certo e mês da fatura pelo fechamento.
DO $$
DECLARE v_n int;
BEGIN
  SELECT confirm_import_items(jsonb_build_array(
    jsonb_build_object('id', (SELECT id FROM import_items WHERE external_id = 'pluggy:tx-compra'),
                       'type', 'Crédito', 'category', 'Alimentação'),
    jsonb_build_object('id', (SELECT id FROM import_items WHERE external_id = 'pluggy:tx-pix'),
                       'type', 'Débito', 'category', 'Alimentação'))) INTO v_n;
  ASSERT v_n = 2, 'confirma 2, confirmou ' || v_n;
  ASSERT (SELECT source FROM transactions WHERE external_id = 'pluggy:tx-compra') = 'open_finance',
    'origem open_finance';
  ASSERT (SELECT amount FROM transactions WHERE external_id = 'pluggy:tx-compra') = -100,
    'compra é saída';
  ASSERT (SELECT billing_date FROM transactions WHERE external_id = 'pluggy:tx-compra') = '2027-01-01',
    'compra em 26/12 num cartão que fecha dia 25 vai para a fatura seguinte';
  ASSERT (SELECT card_id FROM transactions WHERE external_id = 'pluggy:tx-compra') IS NOT NULL,
    'a compra fica no cartão do app';
  -- Confirmar de novo não duplica.
  SELECT confirm_import_items(jsonb_build_array(
    jsonb_build_object('id', (SELECT id FROM import_items WHERE external_id = 'pluggy:tx-pix'),
                       'type', 'Débito'))) INTO v_n;
  ASSERT v_n = 0, 'item já confirmado não entra de novo';
  ASSERT (SELECT count(*) FROM transactions WHERE external_id = 'pluggy:tx-pix') = 1, 'sem duplicata';
END $$;

-- Outro casal: não vê, não liga e não confirma nada de A e B.
SELECT login('c');
DO $$
DECLARE v_n int;
BEGIN
  ASSERT (SELECT count(*) FROM import_items) = 0, 'C não vê a fila de A e B';
  ASSERT (SELECT count(*) FROM pluggy_accounts) = 1, 'C vê só a própria conta';
  SELECT confirm_import_items(jsonb_build_array(jsonb_build_object(
    'id', (SELECT id FROM import_items LIMIT 1), 'type', 'Débito'))) INTO v_n;
  ASSERT v_n = 0, 'C não confirma nada';
END $$;
RESET ROLE;
SELECT set_config('test.ab_card', (SELECT id::text FROM public.pluggy_accounts WHERE account_id = 'card-ab'), false);
SELECT set_config('test.c_card', (SELECT id::text FROM public.pluggy_accounts WHERE account_id = 'card-c'), false);
SELECT set_config('test.app_card', (SELECT id::text FROM public.cards WHERE name = 'Cartão A'), false);
SET ROLE authenticated;
SELECT login('c');
SELECT expect_error(
  $q$SELECT link_pluggy_card(current_setting('test.ab_card')::uuid, NULL)$q$,
  'Conta do banco não encontrada.');
-- C também não liga o próprio cartão do banco a um cartão de A e B.
SELECT expect_error(
  $q$SELECT link_pluggy_card(current_setting('test.c_card')::uuid, current_setting('test.app_card')::uuid)$q$,
  'Cartão não encontrado.');
RESET ROLE;
DO $$
BEGIN
  ASSERT (SELECT card_id FROM public.pluggy_accounts WHERE account_id = 'card-ab') IS NOT NULL,
    'a ligação de A e B continua';
  ASSERT (SELECT card_id FROM public.pluggy_accounts WHERE account_id = 'card-c') IS NULL,
    'C não ligou nada';
END $$;

-- Visitante sem login não chama a função.
SET ROLE anon;
SELECT expect_error(
  $q$SELECT link_pluggy_card(current_setting('test.ab_card')::uuid, NULL)$q$,
  'permission denied for function link_pluggy_card');
RESET ROLE;
