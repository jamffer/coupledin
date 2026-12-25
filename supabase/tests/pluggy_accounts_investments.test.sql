\ir fixtures.sql

-- Contas, saldos e investimentos lidos da Pluggy: o casal só lê; só o servidor grava.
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

SET ROLE service_role;
INSERT INTO public.pluggy_items (couple_id, connected_by, item_id, connector_name, status)
VALUES
  (current_setting('test.couple')::uuid, person('a'), 'item-ab', 'Banco A', 'UPDATED'),
  ((SELECT couple_id FROM public.profiles WHERE id = person('c')), person('c'), 'item-c',
   'Banco C', 'UPDATED');

INSERT INTO public.pluggy_accounts
  (couple_id, item_id, account_id, owner_id, type, subtype, name, number_last4, balance)
VALUES
  (current_setting('test.couple')::uuid, 'item-ab', 'acc-ab', person('a'), 'BANK',
   'CHECKING_ACCOUNT', 'Conta corrente', '1234', 1500.25),
  ((SELECT couple_id FROM public.profiles WHERE id = person('c')), 'item-c', 'acc-c', person('c'),
   'BANK', 'CHECKING_ACCOUNT', 'Conta C', '9999', 10);

INSERT INTO public.pluggy_investments
  (couple_id, item_id, investment_id, owner_id, name, type, balance)
VALUES
  (current_setting('test.couple')::uuid, 'item-ab', 'inv-ab', person('a'), 'CDB 110%',
   'FIXED_INCOME', 5000),
  ((SELECT couple_id FROM public.profiles WHERE id = person('c')), 'item-c', 'inv-c', person('c'),
   'Fundo C', 'MUTUAL_FUND', 70);

-- O servidor não consegue pôr a conta de um item no casal errado.
SELECT expect_error(
  format($q$INSERT INTO public.pluggy_accounts (couple_id, item_id, account_id, type, name, balance)
    VALUES (%L, 'item-c', 'acc-x', 'BANK', 'x', 0)$q$, current_setting('test.couple')),
  'insert or update on table "pluggy_accounts" violates foreign key constraint "pluggy_accounts_item_couple_fkey"');
SELECT expect_error(
  format($q$INSERT INTO public.pluggy_investments (couple_id, item_id, investment_id, type, name, balance)
    VALUES (%L, 'item-c', 'inv-x', 'ETF', 'x', 0)$q$, current_setting('test.couple')),
  'insert or update on table "pluggy_investments" violates foreign key constraint "pluggy_investments_item_couple_fkey"');
-- A mesma conta da Pluggy não entra duas vezes.
SELECT expect_error(
  format($q$INSERT INTO public.pluggy_accounts (couple_id, item_id, account_id, type, name, balance)
    VALUES (%L, 'item-ab', 'acc-ab', 'BANK', 'x', 0)$q$, current_setting('test.couple')),
  'duplicate key value violates unique constraint "pluggy_accounts_account_id_key"');
UPDATE public.pluggy_items SET data_synced_at = now() WHERE item_id = 'item-ab';

-- 1. A e B veem as contas e os investimentos do casal, e só eles.
SET ROLE authenticated;
SELECT login('b');
DO $$
BEGIN
  ASSERT (SELECT count(*) FROM pluggy_accounts) = 1, 'B deveria ver só a conta do casal';
  ASSERT (SELECT balance FROM pluggy_accounts WHERE account_id = 'acc-ab') = 1500.25,
    'B deveria ver o saldo da conta de A';
  ASSERT (SELECT count(*) FROM pluggy_investments) = 1, 'B deveria ver só o investimento do casal';
  ASSERT (SELECT data_synced_at FROM pluggy_items WHERE item_id = 'item-ab') IS NOT NULL,
    'B deveria ver quando os dados foram lidos';
  PERFORM expect_error(
    format('INSERT INTO pluggy_accounts (couple_id, item_id, account_id, type, name, balance) VALUES (%L, %L, %L, %L, %L, 0)',
      get_my_couple_id(), 'item-ab', 'acc-b', 'BANK', 'b'),
    'permission denied for table pluggy_accounts');
  PERFORM expect_error('UPDATE pluggy_accounts SET balance = 0', 'permission denied for table pluggy_accounts');
  PERFORM expect_error('DELETE FROM pluggy_accounts', 'permission denied for table pluggy_accounts');
  PERFORM expect_error('UPDATE pluggy_investments SET balance = 0', 'permission denied for table pluggy_investments');
  PERFORM expect_error('DELETE FROM pluggy_investments', 'permission denied for table pluggy_investments');
END $$;

-- 2. C (outro casal) não vê as contas nem os investimentos de A e B.
SELECT login('c');
DO $$
BEGIN
  ASSERT (SELECT count(*) FROM pluggy_accounts WHERE account_id = 'acc-ab') = 0,
    'C não deveria ver a conta de A e B';
  ASSERT (SELECT count(*) FROM pluggy_investments WHERE investment_id = 'inv-ab') = 0,
    'C não deveria ver o investimento de A e B';
  ASSERT (SELECT count(*) FROM pluggy_accounts) = 1, 'C deveria ver só a própria conta';
END $$;

-- 3. Apagar a conexão apaga as contas e os investimentos dela.
RESET ROLE;
SET ROLE service_role;
DELETE FROM public.pluggy_items WHERE item_id = 'item-ab';
DO $$
BEGIN
  ASSERT (SELECT count(*) FROM public.pluggy_accounts WHERE item_id = 'item-ab') = 0,
    'as contas do item apagado deveriam sair';
  ASSERT (SELECT count(*) FROM public.pluggy_investments WHERE item_id = 'item-ab') = 0,
    'os investimentos do item apagado deveriam sair';
END $$;

-- 4. Quem não entrou não vê nada.
RESET ROLE;
SET ROLE anon;
SELECT expect_error('SELECT count(*) FROM public.pluggy_accounts', 'permission denied for table pluggy_accounts');
SELECT expect_error('SELECT count(*) FROM public.pluggy_investments', 'permission denied for table pluggy_investments');
