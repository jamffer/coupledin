-- Aporte em meta não é gasto nem renda (docs/regras-do-combinado.md, R12).
-- Por isso sai de transactions e ganha registro próprio, com quem aportou.
CREATE TABLE public.goal_contributions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  couple_id uuid NOT NULL REFERENCES public.couples(id) ON DELETE CASCADE,
  -- Excluir a meta mantém o histórico: o acerto do mês depende dele.
  goal_id uuid REFERENCES public.goals(id) ON DELETE SET NULL,
  contributor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  amount numeric(14,2) NOT NULL CHECK (amount > 0 AND amount <> 'NaN'),
  date date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX goal_contributions_couple_date_idx ON public.goal_contributions (couple_id, date);
CREATE INDEX goal_contributions_goal_idx ON public.goal_contributions (goal_id);
CREATE INDEX goal_contributions_contributor_idx ON public.goal_contributions (contributor_id);

ALTER TABLE public.goal_contributions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.goal_contributions FROM anon, authenticated;
GRANT SELECT, INSERT ON public.goal_contributions TO authenticated;
GRANT ALL ON public.goal_contributions TO service_role;

CREATE POLICY "Couple members can view goal contributions"
  ON public.goal_contributions FOR SELECT TO authenticated
  USING (couple_id = public.get_my_couple_id());

CREATE POLICY "Members can record their own goal contributions"
  ON public.goal_contributions FOR INSERT TO authenticated
  WITH CHECK (
    contributor_id = auth.uid()
    AND couple_id = public.get_my_couple_id()
    AND EXISTS (
      SELECT 1 FROM public.goals g
      WHERE g.id = goal_id AND g.couple_id = goal_contributions.couple_id
    )
  );

-- Soma na meta e registra o aporte de uma vez. Devolve o novo total guardado.
-- Roda com as permissões de quem chama (RLS vale normalmente).
CREATE FUNCTION public.contribute_to_goal(p_goal_id uuid, p_amount numeric, p_date date)
RETURNS numeric
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_couple uuid;
  v_saved numeric;
  v_amount numeric := round(p_amount, 2);
BEGIN
  -- No Postgres, NaN é maior que qualquer número.
  IF v_amount IS NULL OR v_amount <= 0 OR v_amount = 'NaN' THEN
    RAISE EXCEPTION 'invalid amount';
  END IF;

  UPDATE public.goals
     SET saved_amount = COALESCE(saved_amount, 0) + v_amount
   WHERE id = p_goal_id AND couple_id = public.get_my_couple_id()
  RETURNING couple_id, saved_amount INTO v_couple, v_saved;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'goal not found';
  END IF;

  INSERT INTO public.goal_contributions (couple_id, goal_id, contributor_id, amount, date)
  VALUES (v_couple, p_goal_id, auth.uid(), v_amount, p_date);

  RETURN v_saved;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.contribute_to_goal(uuid, numeric, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.contribute_to_goal(uuid, numeric, date) TO authenticated;
