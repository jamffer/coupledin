\ir fixtures.sql

-- O acerto antigo (Relatórios) ainda lê couples.settings. Ao aceitar um plano que começa
-- no mês atual, o app copia rendas (em reais) e divisão; "meio a meio" e "mesma sobra"
-- viram "fixed". Plano de mês futuro não mexe no acerto deste mês.
RESET ROLE;
CREATE FUNCTION public.m(n int) RETURNS date LANGUAGE sql STABLE AS $$
  SELECT (date_trunc('month', (now() AT TIME ZONE 'America/Sao_Paulo')::date)
          + make_interval(months => n))::date
$$;
CREATE FUNCTION public.incomes(a bigint, b bigint) RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
  SELECT jsonb_build_object(public.person('a')::text, a, public.person('b')::text, b)
$$;
CREATE FUNCTION public.settings_of(who text) RETURNS jsonb LANGUAGE sql STABLE AS $$
  SELECT c.settings FROM public.couples c
    JOIN public.profiles p ON p.couple_id = c.id WHERE p.id = public.person(who)
$$;
UPDATE public.couples SET settings = jsonb_build_object(
  'divisionModel', 'proportional', 'outra', 1,
  'incomes', jsonb_build_object(person('a')::text, 1000, person('b')::text, 1000))
 WHERE id = (SELECT couple_id FROM public.profiles WHERE id = person('a'));
UPDATE public.couples SET settings = '{"divisionModel":"fixed"}'
 WHERE id = (SELECT couple_id FROM public.profiles WHERE id = person('c'));
SET ROLE authenticated;

-- 1. Plano do mês seguinte: settings não muda.
SELECT login('a');
SELECT set_config('test.p1',
  propose_couple_plan(m(1), 'equal', 300000, 100000, 0, incomes(500000, 500000))::text, false);
SELECT login('b');
SELECT accept_couple_plan(current_setting('test.p1')::uuid);
RESET ROLE;
DO $$
BEGIN
  ASSERT settings_of('a') ->> 'divisionModel' = 'proportional',
    'plano do mês seguinte não deveria mudar a divisão de agora: ' || settings_of('a')::text;
  ASSERT (settings_of('a') -> 'incomes' ->> person('a')::text)::numeric = 1000,
    'plano do mês seguinte não deveria mudar as rendas de agora';
END $$;
SET ROLE authenticated;

-- 2. Plano do mês atual, proporcional: copia rendas em reais e mantém as outras chaves.
SELECT login('a');
SELECT set_config('test.p2',
  propose_couple_plan(m(0), 'proportional', 350000, 150000, 100000, incomes(600050, 400000))::text, false);
SELECT login('b');
SELECT accept_couple_plan(current_setting('test.p2')::uuid);
RESET ROLE;
DO $$
BEGIN
  ASSERT settings_of('a') ->> 'divisionModel' = 'proportional', 'divisão deveria ser proporcional';
  ASSERT (settings_of('a') -> 'incomes' ->> person('a')::text)::numeric = 6000.50,
    'renda de A deveria virar 6000.50 reais: ' || settings_of('a')::text;
  ASSERT (settings_of('a') -> 'incomes' ->> person('b')::text)::numeric = 4000,
    'renda de B deveria virar 4000 reais';
  ASSERT settings_of('a') ->> 'outra' = '1', 'as outras chaves de settings deveriam ficar';
  ASSERT settings_of('c') = '{"divisionModel":"fixed"}'::jsonb, 'o casal de C não deveria mudar';
END $$;
SET ROLE authenticated;

-- 3. "Mesma sobra" no mês atual vira "fixed" (meio a meio) no acerto antigo.
SELECT login('b');
SELECT set_config('test.p3',
  propose_couple_plan(m(0), 'equal_leftover', 300000, 100000, 0, incomes(700000, 300000))::text, false);
SELECT login('a');
SELECT accept_couple_plan(current_setting('test.p3')::uuid);
RESET ROLE;
DO $$
BEGIN
  ASSERT settings_of('a') ->> 'divisionModel' = 'fixed',
    'mesma sobra deveria virar fixed: ' || settings_of('a')::text;
  ASSERT (settings_of('a') -> 'incomes' ->> person('b')::text)::numeric = 3000,
    'renda de B deveria virar 3000 reais';
  ASSERT settings_of('c') = '{"divisionModel":"fixed"}'::jsonb, 'o casal de C não deveria mudar';
END $$;
