\ir fixtures.sql

-- Revisão do QA (Tasks 2 e 3), item 2: com a chave desligada, as telas antigas
-- (modal, recorrências, importação) continuam gravando sem part; o banco preenche.
RESET ROLE;
CREATE TABLE public.ids (name text PRIMARY KEY, id uuid);
GRANT ALL ON public.ids TO authenticated;
-- Como a tela antiga grava: sem part, owner_id nem parcela.
CREATE FUNCTION public.old_tx(p_name text, p_type text, p_category text, p_division text,
  p_responsible uuid, p_description text DEFAULT NULL, p_recurring boolean DEFAULT false,
  p_parent uuid DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE v_id uuid;
BEGIN
  INSERT INTO public.transactions
    (couple_id, user_id, description, amount, category, type, responsible, division,
     responsible_id, is_recurring, recurrence_parent_id)
  VALUES (public.get_my_couple_id(), auth.uid(), coalesce(p_description, p_name), 10, p_category,
          p_type, 'x', p_division, p_responsible, p_recurring, p_parent)
  RETURNING id INTO v_id;
  INSERT INTO public.ids VALUES (p_name, v_id);
  RETURN v_id;
END $$;
GRANT EXECUTE ON FUNCTION public.old_tx(text, text, text, text, uuid, text, boolean, uuid) TO authenticated;
CREATE FUNCTION public.id_of(p_name text) RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT id FROM public.ids WHERE name = p_name
$$;
CREATE FUNCTION public.got(p_name text) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT row(t.part, t.owner_id, t.installment_index, t.installment_count)::text
  FROM public.transactions t WHERE t.id = public.id_of(p_name)
$$;
GRANT EXECUTE ON FUNCTION public.got(text) TO authenticated;
SET ROLE authenticated;

SELECT login('a');
SELECT old_tx('salario', 'Entrada', 'Salário', 'Individual', person('a'));
SELECT old_tx('reembolso', 'Entrada', 'Reembolso', 'Conjunta 50/50', person('a'));
SELECT old_tx('fatura', 'Débito', 'Outros', 'Conjunta 50/50', person('a'), 'Pagamento de fatura');
SELECT old_tx('pessoal_b', 'Débito', 'Roupas', 'Individual', person('b'));
SELECT old_tx('mercado', 'Débito', 'Mercado', 'Proporcional', person('a'));
SELECT old_tx('aluguel', 'Débito', 'Moradia', 'Conjunta 50/50', person('a'), NULL, true);
SELECT old_tx('tv', 'Crédito', 'Casa', 'Conjunta 50/50', person('a'), 'TV (2/10)');
SELECT old_tx('sofa_b', 'Crédito', 'Casa', 'Individual', person('b'), 'Sofá (1/3)');
-- Recorrência copia a parte e o dono da mãe.
SELECT old_tx('academia', 'Débito', 'Saúde', 'Individual', person('b'), NULL, true);
SELECT old_tx('academia_jan', 'Débito', 'Saúde', 'Conjunta 50/50', person('a'), NULL, false,
  id_of('academia'));

DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('salario', '(neutral,,,)'),
    ('reembolso', '(,,,)'),
    ('fatura', '(,,,)'),
    ('pessoal_b', '(personal,' || person('b') || ',,)'),
    ('mercado', '(daily,,,)'),
    ('aluguel', '(fixed,,,)'),
    ('tv', '(fixed,,2,10)'),
    ('sofa_b', '(personal,' || person('b') || ',1,3)'),
    ('academia', '(personal,' || person('b') || ',,)'),
    ('academia_jan', '(personal,' || person('b') || ',,)')
  ) AS v(name, expected) LOOP
    ASSERT got(r.name) = r.expected,
      format('%s: esperava %s, veio %s', r.name, r.expected, got(r.name));
  END LOOP;
END $$;

-- Escolha explícita (tela nova) é respeitada.
DO $$
DECLARE v_id uuid;
BEGIN
  INSERT INTO transactions (couple_id, user_id, description, amount, category, type, responsible,
    division, responsible_id, part)
  VALUES (get_my_couple_id(), auth.uid(), 'meta', 10, 'Viagem', 'Débito', 'x', 'Conjunta 50/50',
    auth.uid(), 'goal')
  RETURNING id INTO v_id;
  INSERT INTO ids VALUES ('explicito', v_id);
  ASSERT got('explicito') = '(goal,,,)', 'parte escolhida deveria ficar: ' || got('explicito');
END $$;

-- Tela antiga muda a divisão: a parte acompanha. Mudar só a descrição não mexe.
DO $$
BEGIN
  UPDATE transactions SET division = 'Individual' WHERE id = id_of('mercado');
  ASSERT got('mercado') = '(personal,' || person('a') || ',,)',
    'trocar para Individual deveria virar pessoal: ' || got('mercado');
  UPDATE transactions SET division = 'Conjunta 50/50', description = 'Feira' WHERE id = id_of('mercado');
  ASSERT got('mercado') = '(daily,,,)', 'voltar para conjunta deveria virar dia a dia: ' || got('mercado');
  UPDATE transactions SET part = 'fixed' WHERE id = id_of('mercado');
  UPDATE transactions SET description = 'Feira grande' WHERE id = id_of('mercado');
  ASSERT got('mercado') = '(fixed,,,)', 'editar a descrição não deveria mudar a parte';
  -- Mudar parte e divisão juntos (tela nova): vale a parte enviada.
  UPDATE transactions SET part = 'daily', division = 'Individual' WHERE id = id_of('mercado');
  ASSERT got('mercado') = '(daily,,,)', 'parte enviada deveria valer: ' || got('mercado');
END $$;

-- C não consegue copiar parte de recorrência de A e B (id de outro casal).
SELECT login('c');
SELECT old_tx('c_filho', 'Débito', 'Saúde', 'Conjunta 50/50', person('c'), NULL, false,
  id_of('academia'));
DO $$
BEGIN
  ASSERT got('c_filho') = '(fixed,,,)',
    'C não deveria herdar a parte de A e B: ' || coalesce(got('c_filho'), 'nulo');
END $$;

-- Reclassificar o que ficou sem parte: só service_role, e não mexe no resto.
SELECT login('a');
DO $$
BEGIN
  BEGIN
    PERFORM public.backfill_transaction_parts();
    ASSERT false, 'authenticated não deveria rodar o preenchimento';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;
RESET ROLE;
ALTER TABLE transactions DISABLE TRIGGER transactions_derive_part_insert;
INSERT INTO transactions (couple_id, user_id, description, amount, category, type, responsible,
  division, responsible_id)
VALUES (current_setting('test.couple')::uuid, person('a'), 'entre_passos (4/6)', 10, 'Casa', 'Crédito',
  'A', 'Proporcional', person('a'));
ALTER TABLE transactions ENABLE TRIGGER transactions_derive_part_insert;
SET ROLE service_role;
DO $$
DECLARE v_n int;
BEGIN
  v_n := public.backfill_transaction_parts();
  ASSERT v_n = 1, 'deveria classificar só o lançamento sem parte, classificou ' || v_n;
  ASSERT (SELECT row(part, installment_index, installment_count)::text FROM transactions
          WHERE description = 'entre_passos (4/6)') = '(fixed,4,6)', 'parcelado deveria virar fixo';
  ASSERT public.backfill_transaction_parts() = 0, 'rodar de novo não deveria mudar nada';
END $$;
RESET ROLE;
