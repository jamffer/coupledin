\ir fixtures.sql

-- QA do PR #10, ressalva 1: editar forma de pagamento ou divisão não pode trocar o dono
-- de um gasto pessoal nem rebaixar uma conta fixa escolhida à mão para o Dia a dia.
RESET ROLE;
CREATE TABLE public.ids (name text PRIMARY KEY, id uuid);
GRANT ALL ON public.ids TO authenticated;
-- Como a tela nova grava: com part e owner_id escolhidos.
CREATE FUNCTION public.new_tx(p_name text, p_type text, p_division text, p_responsible uuid,
  p_part text, p_owner uuid)
RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE v_id uuid;
BEGIN
  INSERT INTO public.transactions
    (couple_id, user_id, description, amount, category, type, responsible, division,
     responsible_id, part, owner_id)
  VALUES (public.get_my_couple_id(), auth.uid(), p_name, -10, 'Outros', p_type, 'x', p_division,
          p_responsible, p_part, p_owner)
  RETURNING id INTO v_id;
  INSERT INTO public.ids VALUES (p_name, v_id);
  RETURN v_id;
END $$;
GRANT EXECUTE ON FUNCTION public.new_tx(text, text, text, uuid, text, uuid) TO authenticated;
CREATE FUNCTION public.id_of(p_name text) RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT id FROM public.ids WHERE name = p_name
$$;
CREATE FUNCTION public.got(p_name text) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT row(t.part, t.owner_id)::text FROM public.transactions t WHERE t.id = public.id_of(p_name)
$$;
GRANT EXECUTE ON FUNCTION public.got(text) TO authenticated;
SET ROLE authenticated;

SELECT login('a');
-- E5: gasto pessoal de Ana pago por Beto.
SELECT new_tx('pessoal_ana_pago_beto', 'Débito', 'Individual', person('b'), 'personal', person('a'));
-- R7: condomínio à vista marcado à mão como conta fixa.
SELECT new_tx('condominio', 'Débito', 'Conjunta 50/50', person('a'), 'fixed', NULL);
SELECT new_tx('iptu', 'Débito', 'Conjunta 50/50', person('a'), 'fixed', NULL);
-- Mudanças que tornam a classificação antiga inválida continuam derivando de novo.
SELECT new_tx('mercado', 'Débito', 'Conjunta 50/50', person('a'), 'daily', NULL);
SELECT new_tx('roupa', 'Débito', 'Individual', person('a'), 'personal', person('a'));

UPDATE transactions SET type = 'Crédito' WHERE id = id_of('pessoal_ana_pago_beto');
UPDATE transactions SET type = 'Crédito' WHERE id = id_of('condominio');
UPDATE transactions SET division = 'Proporcional' WHERE id = id_of('iptu');
UPDATE transactions SET division = 'Individual' WHERE id = id_of('mercado');
UPDATE transactions SET division = 'Conjunta 50/50' WHERE id = id_of('roupa');

DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('pessoal_ana_pago_beto', '(personal,' || person('a') || ')'),
    ('condominio', '(fixed,)'),
    ('iptu', '(fixed,)'),
    ('mercado', '(personal,' || person('a') || ')'),
    ('roupa', '(daily,)')
  ) AS v(name, expected) LOOP
    ASSERT got(r.name) = r.expected,
      format('%s: esperava %s, veio %s', r.name, r.expected, got(r.name));
  END LOOP;
END $$;

-- Escolha explícita na edição continua vencendo.
UPDATE transactions SET part = 'daily', type = 'Débito' WHERE id = id_of('condominio');
DO $$ BEGIN
  ASSERT got('condominio') = '(daily,)', 'parte enviada na edição deveria valer: ' || got('condominio');
END $$;

-- Outro casal não altera nada.
SELECT login('c');
UPDATE transactions SET type = 'Débito', division = 'Conjunta 50/50'
WHERE id = (SELECT id FROM public.ids WHERE name = 'pessoal_ana_pago_beto');
SELECT login('a');
DO $$ BEGIN
  ASSERT got('pessoal_ana_pago_beto') = '(personal,' || person('a') || ')',
    'casal C mudou um lançamento do casal A';
  ASSERT (SELECT type FROM transactions WHERE id = id_of('pessoal_ana_pago_beto')) = 'Crédito',
    'casal C mudou o tipo de um lançamento do casal A';
END $$;
