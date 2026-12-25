\ir fixtures.sql

-- Conexões do Open Finance (Pluggy): o casal só lê; só o servidor (chave de serviço) grava.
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

-- O servidor grava uma conexão de A (casal A e B) e uma de C (outro casal).
SET ROLE service_role;
INSERT INTO public.pluggy_items (couple_id, connected_by, item_id, connector_id, connector_name, status)
VALUES
  (current_setting('test.couple')::uuid, person('a'), 'item-ab', 2, 'Pluggy Bank', 'UPDATED'),
  ((SELECT couple_id FROM public.profiles WHERE id = person('c')), person('c'), 'item-c', 2,
   'Pluggy Bank', 'UPDATING');
-- O mesmo item não entra duas vezes.
SELECT expect_error(
  format('INSERT INTO public.pluggy_items (couple_id, item_id, status) VALUES (%L, %L, %L)',
    current_setting('test.couple'), 'item-ab', 'UPDATED'),
  'duplicate key value violates unique constraint "pluggy_items_item_id_key"');
-- Situação vazia não é aceita.
SELECT expect_error(
  format('INSERT INTO public.pluggy_items (couple_id, item_id, status) VALUES (%L, %L, %L)',
    current_setting('test.couple'), 'item-x', ''),
  'new row for relation "pluggy_items" violates check constraint "pluggy_items_status_check"');

-- 1. A e B veem a conexão do casal, e só ela.
SET ROLE authenticated;
SELECT login('a');
DO $$
BEGIN
  ASSERT (SELECT count(*) FROM pluggy_items) = 1, 'A deveria ver só a conexão do casal';
  ASSERT (SELECT item_id FROM pluggy_items) = 'item-ab', 'A deveria ver item-ab';
END $$;

SELECT login('b');
DO $$
BEGIN
  ASSERT (SELECT count(*) FROM pluggy_items WHERE item_id = 'item-ab') = 1,
    'B deveria ver a conexão que A fez';
  ASSERT (SELECT count(*) FROM pluggy_items WHERE item_id = 'item-c') = 0,
    'B não deveria ver a conexão de C';
  -- Ninguém do casal grava direto: nem criar, nem mudar, nem apagar.
  PERFORM expect_error(
    format('INSERT INTO pluggy_items (couple_id, item_id, status) VALUES (%L, %L, %L)',
      get_my_couple_id(), 'item-b', 'UPDATED'),
    'permission denied for table pluggy_items');
  PERFORM expect_error(
    format('UPDATE pluggy_items SET status = %L WHERE item_id = %L', 'LOGIN_ERROR', 'item-ab'),
    'permission denied for table pluggy_items');
  PERFORM expect_error(format('DELETE FROM pluggy_items WHERE item_id = %L', 'item-ab'),
    'permission denied for table pluggy_items');
END $$;

-- 2. C (outro casal) não vê a conexão de A e B, nem pelo id do item.
SELECT login('c');
DO $$
BEGIN
  ASSERT (SELECT count(*) FROM pluggy_items WHERE item_id = 'item-ab') = 0,
    'C não deveria ver a conexão de A e B';
  ASSERT (SELECT count(*) FROM pluggy_items) = 1, 'C deveria ver só a própria conexão';
  PERFORM expect_error(
    format('UPDATE pluggy_items SET couple_id = get_my_couple_id() WHERE item_id = %L', 'item-ab'),
    'permission denied for table pluggy_items');
END $$;

-- 3. Quem não entrou não vê nada.
RESET ROLE;
SET ROLE anon;
SELECT expect_error('SELECT count(*) FROM public.pluggy_items', 'permission denied for table pluggy_items');
