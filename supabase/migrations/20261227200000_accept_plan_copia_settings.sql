-- O acerto antigo (Relatórios) ainda lê couples.settings. Decisão do CEO (25/12/2026):
-- ao aceitar um plano que começa no mês atual, copiar rendas (centavos → reais) e divisão;
-- "meio a meio" e "mesma sobra" viram "fixed". Plano de mês futuro não muda o acerto de agora.
CREATE OR REPLACE FUNCTION public.accept_couple_plan(p_plan_id uuid)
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

  IF v_plan.starts_month = public.couple_plan_current_month() THEN
    UPDATE public.couples c
       SET settings = coalesce(c.settings, '{}'::jsonb) || jsonb_build_object(
             'divisionModel', CASE WHEN v_plan.model = 'proportional' THEN 'proportional' ELSE 'fixed' END,
             'incomes', (SELECT jsonb_object_agg(i.key, (i.value)::numeric / 100)
                           FROM jsonb_each_text(v_plan.incomes) i))
     WHERE c.id = v_couple;
  END IF;
END;
$$;
