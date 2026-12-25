\ir fixtures.sql

-- Revisão do QA (Tasks 2 e 3), itens 1 e 4: gasto pessoal sempre tem dono do casal,
-- outras partes não guardam dono, e perfil apagado manda o gasto para "Revisar".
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

CREATE TABLE public.ids (name text PRIMARY KEY, id uuid);
GRANT ALL ON public.ids TO authenticated;
CREATE FUNCTION public.tx(p_name text, p_part text, p_owner uuid) RETURNS uuid
LANGUAGE plpgsql AS $$
DECLARE v_id uuid;
BEGIN
  INSERT INTO public.transactions
    (couple_id, user_id, description, amount, category, type, responsible, division,
     responsible_id, part, owner_id)
  VALUES (public.get_my_couple_id(), auth.uid(), p_name, 10, 'Mercado', 'Débito', 'x',
          'Conjunta 50/50', auth.uid(), p_part, p_owner)
  RETURNING id INTO v_id;
  INSERT INTO public.ids VALUES (p_name, v_id);
  RETURN v_id;
END $$;
GRANT EXECUTE ON FUNCTION public.tx(text, text, uuid) TO authenticated;
CREATE FUNCTION public.id_of(p_name text) RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT id FROM public.ids WHERE name = p_name
$$;
SET ROLE authenticated;

SELECT login('a');
-- Pessoal sem dono: recusado ao criar e ao alterar.
SELECT expect_error(format('SELECT tx(%L, %L, NULL)', 'sem_dono', 'personal'),
  'personal needs owner');
SELECT tx('comum', 'daily', NULL);
SELECT expect_error(format('UPDATE transactions SET part = %L WHERE id = %L', 'personal', id_of('comum')),
  'personal needs owner');
SELECT tx('pessoal', 'personal', person('b'));
SELECT expect_error(format('UPDATE transactions SET owner_id = NULL WHERE id = %L', id_of('pessoal')),
  'personal needs owner');

-- Outras partes não guardam dono (nem um dono de fora do casal).
SELECT tx('fixo_com_dono', 'fixed', person('c'));
SELECT tx('revisar_com_dono', NULL, person('b'));
DO $$
DECLARE v_rows int;
BEGIN
  ASSERT (SELECT owner_id FROM transactions WHERE id = id_of('fixo_com_dono')) IS NULL,
    'parte fixa não deveria guardar dono';
  ASSERT (SELECT owner_id FROM transactions WHERE id = id_of('revisar_com_dono')) IS NULL,
    'lançamento sem parte não deveria guardar dono';
  UPDATE transactions SET part = 'daily' WHERE id = id_of('pessoal');
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  ASSERT v_rows = 1, 'A deveria trocar o pessoal para dia a dia';
  ASSERT (SELECT owner_id FROM transactions WHERE id = id_of('pessoal')) IS NULL,
    'ao sair de pessoal, o dono deveria ser limpo';
END $$;
-- Voltar para pessoal exige dono de novo, e do casal.
SELECT expect_error(format('UPDATE transactions SET part = %L WHERE id = %L', 'personal', id_of('pessoal')),
  'personal needs owner');
SELECT expect_error(
  format('UPDATE transactions SET part = %L, owner_id = %L WHERE id = %L', 'personal', person('c'), id_of('pessoal')),
  'owner must belong to the couple');

-- Perfil apagado: o gasto pessoal vai para "Revisar" e a exclusão não trava.
RESET ROLE;
INSERT INTO auth.users (id, email) VALUES ('00000000-0000-0000-0000-00000000000f', 'f@example.com');
ALTER TABLE profiles DISABLE TRIGGER USER;
UPDATE profiles SET couple_id = current_setting('test.couple')::uuid WHERE id = person('f');
ALTER TABLE profiles ENABLE TRIGGER USER;
INSERT INTO transactions (couple_id, user_id, description, amount, category, type, responsible,
  division, responsible_id, part, owner_id)
VALUES (current_setting('test.couple')::uuid, person('a'), 'do_f', 10, 'Roupas', 'Débito', 'F',
  'Individual', person('a'), 'personal', person('f'));
DELETE FROM profiles WHERE id = person('f');
DO $$
BEGIN
  ASSERT (SELECT part IS NULL AND owner_id IS NULL FROM transactions WHERE description = 'do_f'),
    'gasto pessoal de perfil apagado deveria ir para Revisar';
END $$;

-- Sem login (anon) não lê nem escreve lançamentos.
SET ROLE anon;
DO $$
DECLARE v_count int; v_rows int;
BEGIN
  BEGIN
    SELECT count(*) INTO v_count FROM public.transactions;
    ASSERT v_count = 0, 'anon não deveria ver lançamentos, viu ' || v_count;
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    UPDATE public.transactions SET part = 'daily';
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    ASSERT v_rows = 0, 'anon não deveria alterar lançamentos';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    INSERT INTO public.transactions (couple_id, user_id, description, amount, category, type,
      responsible, division)
    VALUES (current_setting('test.couple')::uuid, public.person('a'), 'anon', 1, 'x', 'Débito', 'x',
      'Conjunta 50/50');
    ASSERT false, 'anon não deveria criar lançamento';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;
RESET ROLE;
