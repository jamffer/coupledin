\ir fixtures.sql

-- Plano do casal (R1, R2, R4, R6, R15): proposta de um, aceite do outro.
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

-- Mês atual no fuso do app e o seguinte.
CREATE FUNCTION public.m(n int) RETURNS date LANGUAGE sql STABLE AS $$
  SELECT (date_trunc('month', (now() AT TIME ZONE 'America/Sao_Paulo')::date)
          + make_interval(months => n))::date
$$;
CREATE FUNCTION public.incomes(a bigint, b bigint) RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
  SELECT jsonb_build_object(public.person('a')::text, a, public.person('b')::text, b)
$$;
CREATE TABLE public.ids (name text PRIMARY KEY, id uuid);
GRANT ALL ON public.ids TO authenticated;

-- D e E: outro casal completo, para tentar usar ids de A e B.
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-00000000000d', 'd@example.com'),
  ('00000000-0000-0000-0000-00000000000e', 'e@example.com');
SET ROLE authenticated;
SELECT login('d');
SELECT create_couple('D e E');
SELECT set_config('test.invite_d', get_my_invite_code(), false);
SELECT login('e');
SELECT join_couple_with_invite(current_setting('test.invite_d'));

-- 1. A propõe para o mês atual; os dois veem; ninguém mais.
SELECT login('a');
INSERT INTO ids VALUES ('p0',
  propose_couple_plan(m(0), 'proportional', 350000, 150000, 100000, incomes(600000, 400000)));

DO $$
DECLARE v_plan public.couple_plans;
BEGIN
  SELECT * INTO v_plan FROM couple_plans WHERE id = (SELECT id FROM ids WHERE name = 'p0');
  ASSERT v_plan.status = 'proposed', 'nova proposta deveria ficar pendente';
  ASSERT v_plan.proposed_by = person('a'), 'proposed_by deveria ser A';
  ASSERT v_plan.couple_id = get_my_couple_id(), 'plano deveria ser do casal de A';
  ASSERT v_plan.accepted_at IS NULL, 'proposta não tem aceite';
  PERFORM expect_error(format('SELECT accept_couple_plan(%L)', v_plan.id), 'cannot accept own proposal');
END $$;

SELECT login('b');
DO $$
DECLARE v_id uuid := (SELECT id FROM ids WHERE name = 'p0');
BEGIN
  ASSERT (SELECT count(*) FROM couple_plans WHERE id = v_id) = 1, 'B deveria ver a proposta de A';
  PERFORM expect_error(
    format('INSERT INTO couple_plans (couple_id, starts_month, model, fixed_cents, daily_cents, future_cents, incomes) VALUES (%L, %L, %L, 1, 1, 1, %L)',
      get_my_couple_id(), m(0), 'equal', incomes(1, 1)),
    'permission denied for table couple_plans');
  PERFORM expect_error(format('UPDATE couple_plans SET status = %L WHERE id = %L', 'active', v_id),
    'permission denied for table couple_plans');
  PERFORM expect_error(format('DELETE FROM couple_plans WHERE id = %L', v_id),
    'permission denied for table couple_plans');
END $$;

-- 2. C (sozinho) e D (outro casal) não veem, não aceitam, não recusam, nem com o id.
SELECT login('c');
DO $$
DECLARE v_id uuid := (SELECT id FROM ids WHERE name = 'p0');
BEGIN
  ASSERT (SELECT count(*) FROM couple_plans) = 0, 'C não deveria ver planos de A e B';
  ASSERT (SELECT count(*) FROM get_couple_plan_for_month(m(0))) = 0, 'C não deveria achar plano';
  PERFORM expect_error(format('SELECT accept_couple_plan(%L)', v_id), 'plan not found');
  PERFORM expect_error(format('SELECT reject_couple_plan(%L)', v_id), 'plan not found');
  PERFORM expect_error(
    format('SELECT propose_couple_plan(%L, %L, 1, 1, 1, %L)', m(0), 'equal',
      jsonb_build_object(person('c')::text, 10, person('a')::text, 10)),
    'couple needs two members');
END $$;

SELECT login('d');
DO $$
DECLARE v_id uuid := (SELECT id FROM ids WHERE name = 'p0');
BEGIN
  ASSERT (SELECT count(*) FROM couple_plans) = 0, 'D não deveria ver planos de A e B';
  PERFORM expect_error(format('SELECT accept_couple_plan(%L)', v_id), 'plan not found');
  PERFORM expect_error(format('SELECT reject_couple_plan(%L)', v_id), 'plan not found');
  PERFORM expect_error(
    format('SELECT propose_couple_plan(%L, %L, 1, 1, 1, %L)', m(0), 'equal', incomes(10, 10)),
    'invalid incomes');
END $$;

-- 3. B aceita: o plano vale.
SELECT login('b');
SELECT accept_couple_plan((SELECT id FROM ids WHERE name = 'p0'));
DO $$
DECLARE v_plan public.couple_plans;
BEGIN
  SELECT * INTO v_plan FROM couple_plans WHERE id = (SELECT id FROM ids WHERE name = 'p0');
  ASSERT v_plan.status = 'active', 'aceite deveria ativar o plano';
  ASSERT v_plan.accepted_by = person('b'), 'accepted_by deveria ser B';
  ASSERT v_plan.accepted_at IS NOT NULL, 'accepted_at deveria ser preenchido';
  PERFORM expect_error(format('SELECT accept_couple_plan(%L)', v_plan.id), 'plan not found');
  PERFORM expect_error(format('SELECT reject_couple_plan(%L)', v_plan.id), 'plan not found');
END $$;

SELECT login('a');
DO $$
BEGIN
  ASSERT (SELECT id FROM get_couple_plan_for_month(m(0))) = (SELECT id FROM ids WHERE name = 'p0'),
    'A deveria ver o mesmo plano ativo';
END $$;

-- 4. Valores recusados (R6 e formato), sempre no servidor.
DO $$
DECLARE
  v_ok jsonb := incomes(600000, 400000);
  v_call text := 'SELECT propose_couple_plan(%L, %L, %s, %s, %s, %L)';
BEGIN
  PERFORM expect_error(format(v_call, m(0), 'proportional', -1, 0, 0, v_ok), 'invalid amount');
  PERFORM expect_error(format(v_call, m(0), 'proportional', 'NULL', 0, 0, v_ok), 'invalid amount');
  PERFORM expect_error(format(v_call, m(0), 'proportional', 0, 9007199254740992, 0, v_ok), 'invalid amount');
  PERFORM expect_error(format(v_call, m(0), 'xx', 0, 0, 0, v_ok), 'invalid model');
  PERFORM expect_error(format('SELECT propose_couple_plan(%L, NULL, 0, 0, 0, %L)', m(0), v_ok),
    'invalid model');
  PERFORM expect_error(format(v_call, m(0) + 1, 'equal', 0, 0, 0, v_ok), 'invalid start month');
  PERFORM expect_error(format(v_call, m(-1), 'equal', 0, 0, 0, v_ok), 'invalid start month');
  PERFORM expect_error(format('SELECT propose_couple_plan(NULL, %L, 0, 0, 0, %L)', 'equal', v_ok),
    'invalid start month');

  PERFORM expect_error(format(v_call, m(0), 'equal', 0, 0, 0, '{}'), 'invalid incomes');
  PERFORM expect_error(format(v_call, m(0), 'equal', 0, 0, 0, '[]'), 'invalid incomes');
  PERFORM expect_error(format(v_call, m(0), 'equal', 0, 0, 0, 'null'), 'invalid incomes');
  PERFORM expect_error(format('SELECT propose_couple_plan(%L, %L, 0, 0, 0, NULL)', m(0), 'equal'),
    'invalid incomes');
  PERFORM expect_error(format(v_call, m(0), 'equal', 0, 0, 0,
    jsonb_build_object(person('a')::text, 1)), 'invalid incomes');
  PERFORM expect_error(format(v_call, m(0), 'equal', 0, 0, 0,
    v_ok || jsonb_build_object(person('c')::text, 1)), 'invalid incomes');
  PERFORM expect_error(format(v_call, m(0), 'equal', 0, 0, 0,
    jsonb_build_object(person('a')::text, 1, person('c')::text, 1)), 'invalid incomes');
  PERFORM expect_error(format(v_call, m(0), 'equal', 0, 0, 0,
    jsonb_build_object(person('a')::text, 1.5, person('b')::text, 1)), 'invalid incomes');
  PERFORM expect_error(format(v_call, m(0), 'equal', 0, 0, 0,
    jsonb_build_object(person('a')::text, -1, person('b')::text, 1)), 'invalid incomes');
  PERFORM expect_error(format(v_call, m(0), 'equal', 0, 0, 0,
    jsonb_build_object(person('a')::text, '100', person('b')::text, 1)), 'invalid incomes');
  PERFORM expect_error(format(v_call, m(0), 'equal', 0, 0, 0,
    jsonb_build_object(person('a')::text, 9007199254740992, person('b')::text, 1)), 'invalid incomes');

  -- R6: sem renda, partes acima da renda, livre negativo.
  PERFORM expect_error(format(v_call, m(0), 'equal', 0, 0, 0, incomes(0, 0)), 'plan needs income');
  PERFORM expect_error(format(v_call, m(0), 'proportional', 600000, 300000, 100001, v_ok), 'plan exceeds income');
  PERFORM expect_error(format(v_call, m(0), 'equal', 400000, 0, 0, incomes(600000, 100000)),
    'plan leaves negative free');
  -- R22 no servidor: no meio a meio com total ímpar, quem criou (A) paga o centavo a mais.
  PERFORM expect_error(format(v_call, m(0), 'equal', 3, 0, 0, incomes(1, 2)), 'plan leaves negative free');
  -- Limites exatos passam: livre zero não é negativo.
  PERFORM propose_couple_plan(m(0), 'equal', 3, 0, 0, incomes(2, 1));
  PERFORM propose_couple_plan(m(0), 'proportional', 600000, 300000, 100000, v_ok);
  PERFORM propose_couple_plan(m(0), 'equal_leftover', 1000000, 0, 0, v_ok);
  -- Uma renda zero é aceita (decisão 6: a tela pede a confirmação).
  PERFORM propose_couple_plan(m(0), 'equal_leftover', 100000, 0, 0, incomes(600000, 0));
END $$;

-- 5. Nova proposta substitui a pendente; quem propôs pode cancelar.
SELECT login('a');
INSERT INTO ids VALUES ('q1', propose_couple_plan(m(1), 'equal', 1, 1, 1, incomes(600000, 400000)));
INSERT INTO ids VALUES ('q2', propose_couple_plan(m(1), 'equal', 2, 2, 2, incomes(600000, 400000)));
SELECT login('b');
INSERT INTO ids VALUES ('q3', propose_couple_plan(m(1), 'equal', 3, 3, 3, incomes(600000, 400000)));
DO $$
BEGIN
  ASSERT (SELECT count(*) FROM couple_plans WHERE status = 'proposed') = 1, 'só uma proposta pendente';
  ASSERT (SELECT status FROM couple_plans WHERE id = (SELECT id FROM ids WHERE name = 'q1')) = 'superseded',
    'q1 deveria ser substituída por q2';
  ASSERT (SELECT status FROM couple_plans WHERE id = (SELECT id FROM ids WHERE name = 'q2')) = 'superseded',
    'q2 deveria ser substituída pela contraproposta de B';
  ASSERT (SELECT status FROM couple_plans WHERE id = (SELECT id FROM ids WHERE name = 'q3')) = 'proposed',
    'q3 deveria estar pendente';
  PERFORM expect_error(format('SELECT accept_couple_plan(%L)', (SELECT id FROM ids WHERE name = 'q1')),
    'plan not found');
END $$;
SELECT reject_couple_plan((SELECT id FROM ids WHERE name = 'q3'));
DO $$
DECLARE v_plan public.couple_plans;
BEGIN
  SELECT * INTO v_plan FROM couple_plans WHERE id = (SELECT id FROM ids WHERE name = 'q3');
  ASSERT v_plan.status = 'rejected', 'B deveria cancelar a própria proposta';
  ASSERT v_plan.rejected_by = person('b'), 'rejected_by deveria ser B';
  ASSERT v_plan.rejected_at IS NOT NULL, 'rejected_at deveria ser preenchido';
END $$;
SELECT login('a');
SELECT expect_error(format('SELECT accept_couple_plan(%L)', (SELECT id FROM ids WHERE name = 'q3')),
  'plan not found');

-- 6. Aceitar o plano de janeiro não derruba o de dezembro (R15).
INSERT INTO ids VALUES ('next', propose_couple_plan(m(1), 'equal', 400000, 100000, 100000, incomes(600000, 400000)));
SELECT login('b');
DO $$
BEGIN
  PERFORM expect_error(format('SELECT reject_couple_plan(%L)', gen_random_uuid()), 'plan not found');
  PERFORM accept_couple_plan((SELECT id FROM ids WHERE name = 'next'));
  ASSERT (SELECT status FROM couple_plans WHERE id = (SELECT id FROM ids WHERE name = 'p0')) = 'active',
    'o plano do mês atual deveria continuar ativo';
  ASSERT (SELECT id FROM get_couple_plan_for_month(m(0))) = (SELECT id FROM ids WHERE name = 'p0'),
    'mês atual deveria usar o plano atual';
  ASSERT (SELECT id FROM get_couple_plan_for_month(m(1))) = (SELECT id FROM ids WHERE name = 'next'),
    'mês seguinte deveria usar o plano novo';
  ASSERT (SELECT id FROM get_couple_plan_for_month(m(5))) = (SELECT id FROM ids WHERE name = 'next'),
    'meses depois continuam com o plano mais recente';
  ASSERT (SELECT count(*) FROM get_couple_plan_for_month(m(-1))) = 0, 'antes do primeiro plano não há plano';
  ASSERT (SELECT count(*) FROM couple_plans WHERE status = 'active') = 2, 'dois planos ativos, um por mês de início';
END $$;

-- 7. Aceitar um plano para o mês atual substitui os ativos a partir dele.
SELECT login('a');
INSERT INTO ids VALUES ('now', propose_couple_plan(m(0), 'equal_leftover', 300000, 100000, 100000, incomes(600000, 400000)));
SELECT login('b');
SELECT reject_couple_plan((SELECT id FROM ids WHERE name = 'now'));
SELECT login('a');
INSERT INTO ids VALUES ('now2', propose_couple_plan(m(0), 'equal_leftover', 300000, 100000, 100000, incomes(600000, 400000)));
SELECT login('b');
SELECT accept_couple_plan((SELECT id FROM ids WHERE name = 'now2'));
DO $$
BEGIN
  ASSERT (SELECT status FROM couple_plans WHERE id = (SELECT id FROM ids WHERE name = 'now')) = 'rejected',
    'B recusou a primeira';
  ASSERT (SELECT rejected_by FROM couple_plans WHERE id = (SELECT id FROM ids WHERE name = 'now')) = person('b'),
    'rejected_by deveria ser B';
  ASSERT (SELECT status FROM couple_plans WHERE id = (SELECT id FROM ids WHERE name = 'p0')) = 'superseded',
    'o plano antigo do mês atual deveria ser substituído';
  ASSERT (SELECT status FROM couple_plans WHERE id = (SELECT id FROM ids WHERE name = 'next')) = 'superseded',
    'o plano do mês seguinte também, porque o novo vale desde o mês atual';
  ASSERT (SELECT id FROM get_couple_plan_for_month(m(1))) = (SELECT id FROM ids WHERE name = 'now2'),
    'o mês seguinte passa a usar o plano novo';
  ASSERT (SELECT count(*) FROM couple_plans WHERE status = 'active') = 1, 'um só ativo';
END $$;

-- 8. Proposta antiga cujo mês já passou não é aceita.
RESET ROLE;
INSERT INTO couple_plans (id, couple_id, starts_month, model, fixed_cents, daily_cents, future_cents,
  incomes, status, proposed_by)
VALUES ('30000000-0000-0000-0000-000000000001', current_setting('test.couple')::uuid, m(-1), 'equal',
  0, 0, 0, incomes(1, 1), 'proposed', person('a'));
SET ROLE authenticated;
SELECT login('b');
SELECT expect_error($$SELECT accept_couple_plan('30000000-0000-0000-0000-000000000001')$$, 'invalid start month');

-- 9. Sem login e anon.
SELECT set_config('request.jwt.claim.sub', '', false);
SELECT expect_error(format('SELECT propose_couple_plan(%L, %L, 0, 0, 0, %L)', m(0), 'equal', incomes(1, 1)),
  'not authenticated');
SELECT expect_error(format('SELECT accept_couple_plan(%L)', (SELECT id FROM ids WHERE name = 'now2')),
  'not authenticated');
SELECT expect_error(format('SELECT reject_couple_plan(%L)', (SELECT id FROM ids WHERE name = 'now2')),
  'not authenticated');
DO $$
BEGIN
  ASSERT (SELECT count(*) FROM couple_plans) = 0, 'sem login não vê plano';
END $$;
RESET ROLE;
SET ROLE anon;
SELECT expect_error(format('SELECT propose_couple_plan(%L, %L, 0, 0, 0, %L)', m(0), 'equal', incomes(1, 1)),
  'permission denied for function propose_couple_plan');
SELECT expect_error(format('SELECT accept_couple_plan(%L)', gen_random_uuid()),
  'permission denied for function accept_couple_plan');
SELECT expect_error(format('SELECT reject_couple_plan(%L)', gen_random_uuid()),
  'permission denied for function reject_couple_plan');
SELECT expect_error('SELECT count(*) FROM couple_plans', 'permission denied for table couple_plans');
RESET ROLE;
