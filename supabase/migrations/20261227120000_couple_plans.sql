-- O combinado do casal (docs/regras-do-combinado.md, R1, R2, R4, R6, R15 e R22).
-- Um propõe, o outro aceita. Valores em centavos inteiros. Só as funções abaixo gravam;
-- a tela só lê. couples.settings continua como está (o acerto antigo depende dele).

CREATE TABLE public.couple_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  couple_id uuid NOT NULL REFERENCES public.couples(id) ON DELETE CASCADE,
  -- Mês em que o plano começa a valer (sempre dia 1).
  starts_month date NOT NULL CHECK (starts_month = date_trunc('month', starts_month)::date),
  model text NOT NULL CHECK (model IN ('proportional', 'equal', 'equal_leftover')),
  -- Até 2^53 - 1: o cálculo do app usa número inteiro seguro do JavaScript.
  fixed_cents bigint NOT NULL CHECK (fixed_cents BETWEEN 0 AND 9007199254740991),
  daily_cents bigint NOT NULL CHECK (daily_cents BETWEEN 0 AND 9007199254740991),
  future_cents bigint NOT NULL CHECK (future_cents BETWEEN 0 AND 9007199254740991),
  -- { "<id do perfil>": centavos } com exatamente os dois membros (conferido na proposta).
  incomes jsonb NOT NULL CHECK (jsonb_typeof(incomes) = 'object'),
  status text NOT NULL DEFAULT 'proposed'
    CHECK (status IN ('proposed', 'active', 'superseded', 'rejected')),
  proposed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  accepted_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  -- Quem recusou ou, se for quem propôs, cancelou.
  rejected_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  accepted_at timestamptz,
  rejected_at timestamptz
);

-- Um plano ativo por mês de início: aceitar o plano de janeiro não derruba o de dezembro.
CREATE UNIQUE INDEX couple_plans_one_active_per_start
  ON public.couple_plans (couple_id, starts_month) WHERE status = 'active';
-- Uma proposta pendente por casal; uma nova proposta substitui a anterior.
CREATE UNIQUE INDEX couple_plans_one_proposed
  ON public.couple_plans (couple_id) WHERE status = 'proposed';
CREATE INDEX couple_plans_couple_idx ON public.couple_plans (couple_id, starts_month);

ALTER TABLE public.couple_plans ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.couple_plans FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.couple_plans TO authenticated;
GRANT ALL ON public.couple_plans TO service_role;

CREATE POLICY "Couple members can view their plans"
  ON public.couple_plans FOR SELECT TO authenticated
  USING (couple_id = public.get_my_couple_id());

-- Mês atual no fuso do app (o banco roda em UTC; 22h do dia 31 já seria o mês seguinte).
CREATE FUNCTION public.couple_plan_current_month()
RETURNS date
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT date_trunc('month', (now() AT TIME ZONE 'America/Sao_Paulo'))::date
$$;

-- Livre do plano de cada pessoa, igual a src/lib/combinado/plan.ts (R4 e R22):
-- arredonda a parte de quem criou (mais próximo, empate para cima); o outro fica com o resto.
CREATE FUNCTION public.couple_plan_free(
  p_model text, p_parts bigint, p_income_creator bigint, p_income_partner bigint,
  OUT free_creator numeric, OUT free_partner numeric)
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE
  v_num numeric;
  v_den numeric;
  v_creator numeric;
BEGIN
  IF p_model = 'proportional' THEN
    v_num := p_parts::numeric * p_income_creator;
    v_den := p_income_creator::numeric + p_income_partner;
  ELSIF p_model = 'equal' THEN
    v_num := p_parts;
    v_den := 2;
  ELSE -- equal_leftover: livres iguais; o criador contribui (partes + renda dele − renda do outro) ÷ 2.
    v_num := p_parts::numeric + p_income_creator - p_income_partner;
    v_den := 2;
  END IF;
  -- Divisão inteira com piso, exata em numeric (div() trunca para zero).
  v_creator := div(2 * v_num + v_den, 2 * v_den);
  IF mod(2 * v_num + v_den, 2 * v_den) <> 0 AND (2 * v_num + v_den) < 0 THEN
    v_creator := v_creator - 1;
  END IF;
  free_creator := p_income_creator - v_creator;
  free_partner := p_income_partner - (p_parts - v_creator);
END;
$$;

-- Confere tudo o que a tela também confere (R6). Erros com códigos estáveis em inglês:
-- a tela traduz para português (Task 4).
CREATE FUNCTION public.propose_couple_plan(
  p_starts_month date,
  p_model text,
  p_fixed_cents bigint,
  p_daily_cents bigint,
  p_future_cents bigint,
  p_incomes jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_couple uuid;
  v_creator uuid;
  v_members uuid[];
  v_partner uuid;
  v_income_creator bigint;
  v_income_partner bigint;
  v_value jsonb;
  v_parts numeric;
  v_free record;
  v_id uuid;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
  v_couple := public.get_my_couple_id();
  IF v_couple IS NULL THEN RAISE EXCEPTION 'couple needs two members'; END IF;

  -- Trava o casal: duas propostas ao mesmo tempo viram uma fila.
  SELECT c.created_by INTO v_creator FROM public.couples c WHERE c.id = v_couple FOR UPDATE;
  SELECT array_agg(p.id ORDER BY p.created_at, p.id) INTO v_members
    FROM public.profiles p WHERE p.couple_id = v_couple;
  IF coalesce(array_length(v_members, 1), 0) <> 2 THEN
    RAISE EXCEPTION 'couple needs two members';
  END IF;
  IF v_creator IS NULL OR NOT v_creator = ANY (v_members) THEN v_creator := v_members[1]; END IF;
  v_partner := CASE WHEN v_members[1] = v_creator THEN v_members[2] ELSE v_members[1] END;

  IF p_starts_month IS NULL
     OR p_starts_month <> date_trunc('month', p_starts_month)::date
     OR p_starts_month < public.couple_plan_current_month() THEN
    RAISE EXCEPTION 'invalid start month';
  END IF;
  IF p_model IS NULL OR p_model NOT IN ('proportional', 'equal', 'equal_leftover') THEN
    RAISE EXCEPTION 'invalid model';
  END IF;
  IF p_fixed_cents IS NULL OR p_daily_cents IS NULL OR p_future_cents IS NULL
     OR least(p_fixed_cents, p_daily_cents, p_future_cents) < 0
     OR greatest(p_fixed_cents, p_daily_cents, p_future_cents) > 9007199254740991 THEN
    RAISE EXCEPTION 'invalid amount';
  END IF;

  -- Rendas: exatamente os dois membros, inteiros não negativos. Uma checagem por vez:
  -- o Postgres não garante a ordem das partes de um OR.
  IF p_incomes IS NULL OR jsonb_typeof(p_incomes) <> 'object' THEN
    RAISE EXCEPTION 'invalid incomes';
  END IF;
  IF (SELECT count(*) FROM jsonb_object_keys(p_incomes)) <> 2
     OR NOT (p_incomes ? v_creator::text AND p_incomes ? v_partner::text) THEN
    RAISE EXCEPTION 'invalid incomes';
  END IF;
  FOREACH v_value IN ARRAY ARRAY[p_incomes -> v_creator::text, p_incomes -> v_partner::text] LOOP
    IF jsonb_typeof(v_value) <> 'number' THEN RAISE EXCEPTION 'invalid incomes'; END IF;
    IF (v_value #>> '{}')::numeric <> trunc((v_value #>> '{}')::numeric)
       OR (v_value #>> '{}')::numeric NOT BETWEEN 0 AND 9007199254740991 THEN
      RAISE EXCEPTION 'invalid incomes';
    END IF;
  END LOOP;
  v_income_creator := (p_incomes ->> v_creator::text)::bigint;
  v_income_partner := (p_incomes ->> v_partner::text)::bigint;

  -- R6: com renda, as partes cabem na renda e ninguém fica com livre negativo.
  IF v_income_creator + v_income_partner = 0 THEN RAISE EXCEPTION 'plan needs income'; END IF;
  v_parts := p_fixed_cents::numeric + p_daily_cents + p_future_cents;
  IF v_parts > v_income_creator::numeric + v_income_partner THEN
    RAISE EXCEPTION 'plan exceeds income';
  END IF;
  SELECT * INTO v_free FROM public.couple_plan_free(
    p_model, v_parts::bigint, v_income_creator, v_income_partner);
  IF v_free.free_creator < 0 OR v_free.free_partner < 0 THEN
    RAISE EXCEPTION 'plan leaves negative free';
  END IF;

  -- A proposta nova substitui a pendente (de qualquer um dos dois).
  UPDATE public.couple_plans SET status = 'superseded'
   WHERE couple_id = v_couple AND status = 'proposed';

  INSERT INTO public.couple_plans (couple_id, starts_month, model, fixed_cents, daily_cents,
    future_cents, incomes, status, proposed_by)
  VALUES (v_couple, p_starts_month, p_model, p_fixed_cents, p_daily_cents, p_future_cents,
    jsonb_build_object(v_creator::text, v_income_creator, v_partner::text, v_income_partner),
    'proposed', v_user)
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

-- Só o parceiro aceita (R2). O plano vale do mês de início em diante; planos ativos que
-- começam nesse mês ou depois são substituídos, os anteriores continuam valendo (R15).
CREATE FUNCTION public.accept_couple_plan(p_plan_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_couple uuid;
  v_plan public.couple_plans;
  v_members uuid[];
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
  v_couple := public.get_my_couple_id();
  IF v_couple IS NULL THEN RAISE EXCEPTION 'plan not found'; END IF;
  PERFORM 1 FROM public.couples c WHERE c.id = v_couple FOR UPDATE;

  SELECT * INTO v_plan FROM public.couple_plans cp
   WHERE cp.id = p_plan_id AND cp.couple_id = v_couple AND cp.status = 'proposed'
   FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'plan not found'; END IF;
  IF v_plan.proposed_by = v_user THEN RAISE EXCEPTION 'cannot accept own proposal'; END IF;

  SELECT array_agg(p.id) INTO v_members FROM public.profiles p WHERE p.couple_id = v_couple;
  IF coalesce(array_length(v_members, 1), 0) <> 2 THEN
    RAISE EXCEPTION 'couple needs two members';
  END IF;
  IF (SELECT count(*) FROM jsonb_object_keys(v_plan.incomes)) <> 2
     OR NOT (v_plan.incomes ? v_members[1]::text AND v_plan.incomes ? v_members[2]::text) THEN
    RAISE EXCEPTION 'invalid incomes';
  END IF;
  -- Proposta esquecida: o mês já passou, o casal propõe de novo.
  IF v_plan.starts_month < public.couple_plan_current_month() THEN
    RAISE EXCEPTION 'invalid start month';
  END IF;

  UPDATE public.couple_plans SET status = 'superseded'
   WHERE couple_id = v_couple AND status = 'active' AND starts_month >= v_plan.starts_month;
  UPDATE public.couple_plans
     SET status = 'active', accepted_by = v_user, accepted_at = now()
   WHERE id = v_plan.id;
END;
$$;

-- O parceiro recusa, ou quem propôs cancela a própria proposta.
CREATE FUNCTION public.reject_couple_plan(p_plan_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_couple uuid;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
  v_couple := public.get_my_couple_id();
  IF v_couple IS NULL THEN RAISE EXCEPTION 'plan not found'; END IF;
  PERFORM 1 FROM public.couples c WHERE c.id = v_couple FOR UPDATE;

  UPDATE public.couple_plans
     SET status = 'rejected', rejected_by = v_user, rejected_at = now()
   WHERE id = p_plan_id AND couple_id = v_couple AND status = 'proposed';
  IF NOT FOUND THEN RAISE EXCEPTION 'plan not found'; END IF;
END;
$$;

-- O plano que vale em um mês: o ativo com o maior mês de início até ele.
-- Roda com as permissões de quem chama: a RLS limita ao próprio casal.
CREATE FUNCTION public.get_couple_plan_for_month(p_month date)
RETURNS SETOF public.couple_plans
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT * FROM public.couple_plans
   WHERE couple_id = public.get_my_couple_id()
     AND status = 'active'
     AND starts_month <= date_trunc('month', p_month)::date
   ORDER BY starts_month DESC
   LIMIT 1
$$;

REVOKE EXECUTE ON FUNCTION public.couple_plan_current_month() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.couple_plan_free(text, bigint, bigint, bigint) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.propose_couple_plan(date, text, bigint, bigint, bigint, jsonb) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.accept_couple_plan(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.reject_couple_plan(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.get_couple_plan_for_month(date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.couple_plan_current_month() TO authenticated;
GRANT EXECUTE ON FUNCTION public.couple_plan_free(text, bigint, bigint, bigint) TO authenticated;
GRANT EXECUTE ON FUNCTION public.propose_couple_plan(date, text, bigint, bigint, bigint, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.accept_couple_plan(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reject_couple_plan(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_couple_plan_for_month(date) TO authenticated;
