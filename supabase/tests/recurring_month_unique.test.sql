\ir fixtures.sql

-- Contas fixas: o app gera a conta do mês com
--   upsert(..., { onConflict: "recurrence_parent_id,generated_for_month", ignoreDuplicates: true })
-- que o PostgREST traduz para INSERT ... ON CONFLICT (recurrence_parent_id, generated_for_month) DO NOTHING,
-- sem WHERE. Com índice parcial, o Postgres recusa a instrução (42P10).

SELECT login('a');
CREATE FUNCTION pg_temp.generate(p_parent uuid) RETURNS void LANGUAGE sql AS $$
  INSERT INTO public.transactions
    (couple_id, user_id, description, amount, category, type, responsible, division,
     responsible_id, date, is_recurring, recurrence_parent_id, generated_for_month)
  VALUES (current_setting('test.couple')::uuid, public.person('a'), 'Aluguel', 1500, 'Moradia',
          'Débito', 'A', 'Conjunta 50/50', public.person('a'), '2026-12-05', false,
          p_parent, '2026-12-01')
  ON CONFLICT (recurrence_parent_id, generated_for_month) DO NOTHING
$$;

DO $$
DECLARE v_parent uuid;
BEGIN
  INSERT INTO public.transactions
    (couple_id, user_id, description, amount, category, type, responsible, division,
     responsible_id, date, is_recurring)
  VALUES (current_setting('test.couple')::uuid, public.person('a'), 'Aluguel', 1500, 'Moradia',
          'Débito', 'A', 'Conjunta 50/50', public.person('a'), '2026-11-05', true)
  RETURNING id INTO v_parent;

  -- Abrir o app duas vezes no mesmo mês gera uma única conta.
  PERFORM pg_temp.generate(v_parent);
  PERFORM pg_temp.generate(v_parent);
  ASSERT (SELECT count(*) FROM public.transactions WHERE recurrence_parent_id = v_parent) = 1,
    'a conta fixa do mês deveria existir uma única vez';

  -- O parceiro também abre o app: continua uma só.
  PERFORM set_config('test.parent', v_parent::text, false);
END $$;

SELECT login('b');
DO $$
BEGIN
  INSERT INTO public.transactions
    (couple_id, user_id, description, amount, category, type, responsible, division,
     responsible_id, date, is_recurring, recurrence_parent_id, generated_for_month)
  VALUES (current_setting('test.couple')::uuid, public.person('b'), 'Aluguel', 1500, 'Moradia',
          'Débito', 'A', 'Conjunta 50/50', public.person('a'), '2026-12-05', false,
          current_setting('test.parent')::uuid, '2026-12-01')
  ON CONFLICT (recurrence_parent_id, generated_for_month) DO NOTHING;
  ASSERT (SELECT count(*) FROM public.transactions
          WHERE recurrence_parent_id = current_setting('test.parent')::uuid) = 1,
    'o parceiro não deveria duplicar a conta fixa do mês';
END $$;

-- Lançamentos comuns (sem conta fixa de origem) continuam livres para repetir.
DO $$
BEGIN
  INSERT INTO public.transactions
    (couple_id, user_id, description, amount, category, type, responsible, division, responsible_id)
  SELECT current_setting('test.couple')::uuid, public.person('b'), 'Café', 8, 'Mercado', 'Débito',
         'B', 'Conjunta 50/50', public.person('b')
  FROM generate_series(1, 2);
  ASSERT (SELECT count(*) FROM public.transactions WHERE description = 'Café') = 2,
    'lançamentos comuns não deveriam colidir no índice das contas fixas';
END $$;

-- O índice continua único por conta fixa e mês, e sem WHERE.
RESET ROLE;
DO $$
BEGIN
  ASSERT EXISTS (
    SELECT 1 FROM pg_index i JOIN pg_class c ON c.oid = i.indexrelid
    WHERE c.relname = 'transactions_recurring_month_unique' AND i.indisunique AND i.indpred IS NULL
  ), 'transactions_recurring_month_unique deveria ser único e sem WHERE';
END $$;
