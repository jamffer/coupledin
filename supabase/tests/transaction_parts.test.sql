\ir fixtures.sql

-- Parte e dono de cada lançamento (R3, R10, R11, E5) e parcelas (R14).
RESET ROLE;
CREATE FUNCTION public.expect_error(p_sql text, p_msg text) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE v_passed boolean := false;
BEGIN
  BEGIN
    EXECUTE p_sql;
    v_passed := true;
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE p_msg THEN
      RAISE EXCEPTION 'esperava "%", veio "%" em: %', p_msg, SQLERRM, p_sql;
    END IF;
  END;
  IF v_passed THEN RAISE EXCEPTION 'esperava "%", mas passou: %', p_msg, p_sql; END IF;
END $$;

CREATE TABLE public.ids (name text PRIMARY KEY, id uuid);
GRANT ALL ON public.ids TO authenticated;

-- Lançamento simples do casal de A e B, criado por A.
CREATE FUNCTION public.tx(p_name text, p_user text, p_couple uuid, p_part text, p_owner uuid)
RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE v_id uuid;
BEGIN
  INSERT INTO public.transactions
    (couple_id, user_id, description, amount, category, type, responsible, division,
     responsible_id, part, owner_id)
  VALUES (p_couple, public.person(p_user), p_name, 10, 'Mercado', 'Débito', p_user,
          'Conjunta 50/50', public.person(p_user), p_part, p_owner)
  RETURNING id INTO v_id;
  INSERT INTO public.ids VALUES (p_name, v_id);
  RETURN v_id;
END $$;
GRANT EXECUTE ON FUNCTION public.tx(text, text, uuid, text, uuid) TO authenticated;

CREATE FUNCTION public.id_of(p_name text) RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT id FROM public.ids WHERE name = p_name
$$;
SET ROLE authenticated;

-- 1. E5: A marca um gasto como pessoal de B, e B vê.
SELECT login('a');
SELECT tx('pessoal_b', 'a', current_setting('test.couple')::uuid, 'personal', person('b'));
SELECT tx('comum', 'a', current_setting('test.couple')::uuid, 'daily', NULL);
SELECT login('b');
DO $$
BEGIN
  ASSERT (SELECT part = 'personal' AND owner_id = person('b')
          FROM transactions WHERE id = id_of('pessoal_b')),
    'B deveria ver o gasto como pessoal dele';
END $$;

-- 2. Dono precisa ser do mesmo casal.
SELECT login('a');
SELECT expect_error(
  format('SELECT tx(%L, %L, %L, %L, %L)', 'dono_c', 'a', current_setting('test.couple'), 'personal', person('c')),
  'owner must belong to the couple');
SELECT expect_error(
  format('UPDATE transactions SET part = %L, owner_id = %L WHERE id = %L', 'personal', person('c'), id_of('comum')),
  'owner must belong to the couple');
SELECT expect_error(
  format('UPDATE transactions SET part = %L, owner_id = %L WHERE id = %L', 'personal', '00000000-0000-0000-0000-0000000000ff', id_of('comum')),
  'owner must belong to the couple');
-- Valores fora da lista e parcelas inválidas.
SELECT expect_error(
  format('UPDATE transactions SET part = %L WHERE id = %L', 'xx', id_of('comum')),
  '%violates check constraint%');
SELECT expect_error(
  format('UPDATE transactions SET installment_index = 3, installment_count = 2 WHERE id = %L', id_of('comum')),
  '%violates check constraint%');
SELECT expect_error(
  format('UPDATE transactions SET installment_index = 0, installment_count = 2 WHERE id = %L', id_of('comum')),
  '%violates check constraint%');
SELECT expect_error(
  format('UPDATE transactions SET installment_index = 1 WHERE id = %L', id_of('comum')),
  '%violates check constraint%');
SELECT expect_error(
  format('UPDATE transactions SET installment_count = 2 WHERE id = %L', id_of('comum')),
  '%violates check constraint%');
DO $$
DECLARE v_rows int;
BEGIN
  UPDATE transactions SET part = 'fixed', installment_index = 2, installment_count = 10
  WHERE id = id_of('comum');
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  ASSERT v_rows = 1, 'A deveria alterar parte e parcela do próprio lançamento';
  UPDATE transactions SET owner_id = person('a'), part = 'personal' WHERE id = id_of('comum');
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  ASSERT v_rows = 1, 'A deveria marcar o lançamento como pessoal dele';
END $$;

-- 3. C não vê nem altera parte ou dono do casal de A e B, e não usa A como dono.
SELECT login('c');
DO $$
DECLARE v_rows int;
BEGIN
  ASSERT (SELECT count(*) FROM transactions WHERE id = id_of('pessoal_b')) = 0,
    'C não deveria ver lançamentos de A e B';
  UPDATE transactions SET part = 'daily', owner_id = NULL WHERE id = id_of('pessoal_b');
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  ASSERT v_rows = 0, 'C não deveria alterar lançamento de A e B';
  UPDATE transactions SET owner_id = person('c') WHERE id = id_of('comum');
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  ASSERT v_rows = 0, 'C não deveria se pôr como dono de lançamento de A e B';
END $$;
SELECT tx('do_c', 'c', get_my_couple_id(), 'daily', NULL);
SELECT expect_error(
  format('UPDATE transactions SET part = %L, owner_id = %L WHERE id = %L', 'personal', person('a'), id_of('do_c')),
  'owner must belong to the couple');
SELECT expect_error(
  format('SELECT tx(%L, %L, %L, %L, %L)', 'c_dono_a', 'c', get_my_couple_id(), 'personal', person('a')),
  'owner must belong to the couple');

-- 4. Regra atual: B não altera lançamento criado por A (só quem criou).
SELECT login('b');
DO $$
DECLARE v_rows int;
BEGIN
  UPDATE transactions SET part = 'daily' WHERE id = id_of('pessoal_b');
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  ASSERT v_rows = 0, 'B não deveria alterar lançamento de A';
END $$;

-- 5. Se o dono sai do casal, editar outros campos continua funcionando;
--    só não dá para escolher de novo alguém de fora.
RESET ROLE;
ALTER TABLE profiles DISABLE TRIGGER USER;
UPDATE profiles SET couple_id = NULL WHERE id = person('b');
ALTER TABLE profiles ENABLE TRIGGER USER;
SET ROLE authenticated;
SELECT login('a');
DO $$
DECLARE v_rows int;
BEGIN
  UPDATE transactions SET description = 'editado' WHERE id = id_of('pessoal_b');
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  ASSERT v_rows = 1, 'A deveria editar a descrição mesmo com B fora do casal';
END $$;
SELECT expect_error(
  format('UPDATE transactions SET owner_id = %L WHERE id = %L', person('b'), id_of('comum')),
  'owner must belong to the couple');
RESET ROLE;
ALTER TABLE profiles DISABLE TRIGGER USER;
UPDATE profiles SET couple_id = current_setting('test.couple')::uuid WHERE id = person('b');
ALTER TABLE profiles ENABLE TRIGGER USER;

-- 6. Preenchimento dos lançamentos antigos (só onde part é nulo).
-- Simula linhas gravadas antes das migrations (sem o preenchimento automático de 20261227150000).
ALTER TABLE transactions DISABLE TRIGGER transactions_derive_part_insert;
INSERT INTO goals (id, couple_id, title, target_amount)
VALUES ('40000000-0000-0000-0000-000000000001', current_setting('test.couple')::uuid, 'Viagem', 1000);

CREATE FUNCTION public.legacy(p_name text, p_type text, p_category text, p_division text,
  p_responsible uuid, p_recurring boolean DEFAULT false, p_parent uuid DEFAULT NULL,
  p_goal uuid DEFAULT NULL, p_description text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE v_id uuid;
BEGIN
  INSERT INTO public.transactions
    (couple_id, user_id, description, amount, category, type, responsible, division,
     responsible_id, is_recurring, recurrence_parent_id, goal_id)
  VALUES (current_setting('test.couple')::uuid, public.person('a'),
          coalesce(p_description, p_name), 10, p_category, p_type, 'A', p_division,
          p_responsible, p_recurring, p_parent, p_goal)
  RETURNING id INTO v_id;
  INSERT INTO public.ids VALUES (p_name, v_id);
END $$;

SELECT legacy('salario', 'Entrada', 'Salário', 'Individual', person('a'));
SELECT legacy('reembolso', 'Entrada', 'Reembolso', 'Conjunta 50/50', person('a'));
SELECT legacy('fatura', 'Débito', 'Outros', 'Conjunta 50/50', person('a'),
  p_description => 'Pagamento de fatura Nubank');
SELECT legacy('fatura2', 'Débito', 'Outros', 'Individual', person('b'),
  p_description => 'PGTO FATURA CARTAO');
SELECT legacy('meta', 'Débito', 'Viagem', 'Conjunta 50/50', person('a'),
  p_goal => '40000000-0000-0000-0000-000000000001');
SELECT legacy('pessoal_a', 'Crédito', 'Roupas', 'Individual', person('a'));
SELECT legacy('pessoal_c', 'Débito', 'Roupas', 'Individual', person('c'));
SELECT legacy('pessoal_sem', 'Débito', 'Roupas', 'Individual', NULL);
SELECT legacy('aluguel', 'Débito', 'Moradia', 'Conjunta 50/50', person('a'), p_recurring => true);
SELECT legacy('aluguel_jan', 'Débito', 'Moradia', 'Proporcional', person('a'),
  p_parent => id_of('aluguel'));
SELECT legacy('tv', 'Crédito', 'Casa', 'Conjunta 50/50', person('a'),
  p_description => 'TV (3/10)');
SELECT legacy('mercado', 'Débito', 'Mercado', 'Proporcional', person('a'));
SELECT legacy('estranho', 'Saída', 'Mercado', 'Conjunta 50/50', person('a'));
SELECT legacy('divisao_nova', 'Débito', 'Mercado', 'Outra', person('a'));
SELECT legacy('parcela_1', 'Crédito', 'Casa', 'Individual', person('b'),
  p_description => 'Sofá (1/1)');
SELECT legacy('parcela_ruim', 'Crédito', 'Casa', 'Conjunta 50/50', person('a'),
  p_description => 'Geladeira (5/3)');
-- Já classificado pelo app novo: o preenchimento não mexe.
SELECT legacy('ja_feito', 'Débito', 'Mercado', 'Individual', person('a'));
UPDATE transactions SET part = 'daily' WHERE id = id_of('ja_feito');
ALTER TABLE transactions ENABLE TRIGGER transactions_derive_part_insert;

\ir ../migrations/20261227130000_transaction_parts.sql

DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT * FROM (VALUES
      ('salario',      'neutral',  NULL::uuid,  NULL::int, NULL::int),
      ('reembolso',    NULL,       NULL,        NULL,      NULL),
      ('fatura',       NULL,       NULL,        NULL,      NULL),
      ('fatura2',      NULL,       NULL,        NULL,      NULL),
      ('meta',         'goal',     NULL,        NULL,      NULL),
      ('pessoal_a',    'personal', person('a'), NULL,      NULL),
      ('pessoal_c',    NULL,       NULL,        NULL,      NULL),
      ('pessoal_sem',  NULL,       NULL,        NULL,      NULL),
      ('aluguel',      'fixed',    NULL,        NULL,      NULL),
      ('aluguel_jan',  'fixed',    NULL,        NULL,      NULL),
      ('tv',           'fixed',    NULL,        3,         10),
      ('mercado',      'daily',    NULL,        NULL,      NULL),
      ('estranho',     NULL,       NULL,        NULL,      NULL),
      ('divisao_nova', NULL,       NULL,        NULL,      NULL),
      ('parcela_1',    'personal', person('b'), NULL,      NULL),
      ('parcela_ruim', 'daily',    NULL,        NULL,      NULL),
      ('ja_feito',     'daily',    NULL,        NULL,      NULL)
    ) AS v(name, part, owner, idx, cnt)
  LOOP
    ASSERT (SELECT t.part IS NOT DISTINCT FROM r.part
              AND t.owner_id IS NOT DISTINCT FROM r.owner
              AND t.installment_index IS NOT DISTINCT FROM r.idx::smallint
              AND t.installment_count IS NOT DISTINCT FROM r.cnt::smallint
            FROM transactions t WHERE t.id = id_of(r.name)),
      format('preenchimento de %s: esperava part=%s owner=%s parcela=%s/%s, veio %s',
        r.name, r.part, r.owner, r.idx, r.cnt,
        (SELECT row(t.part, t.owner_id, t.installment_index, t.installment_count)::text
         FROM transactions t WHERE t.id = id_of(r.name)));
  END LOOP;
  -- Lançamentos novos que já tinham parte e dono não mudam.
  ASSERT (SELECT part = 'personal' AND owner_id = person('b')
          FROM transactions WHERE id = id_of('pessoal_b')),
    'preenchimento não deveria mexer no que já tinha parte';
END $$;

-- Rodar de novo não muda nada.
CREATE TABLE snapshot AS
  SELECT id, part, owner_id, installment_index, installment_count FROM transactions;
\ir ../migrations/20261227130000_transaction_parts.sql
DO $$
BEGIN
  ASSERT NOT EXISTS (
    SELECT 1 FROM transactions t JOIN snapshot s USING (id)
    WHERE row(t.part, t.owner_id, t.installment_index, t.installment_count)
          IS DISTINCT FROM row(s.part, s.owner_id, s.installment_index, s.installment_count)),
    'rodar a migration de novo não deveria mudar nada';
END $$;
