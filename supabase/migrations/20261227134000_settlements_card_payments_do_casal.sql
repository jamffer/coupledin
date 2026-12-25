-- Acertos e pagamentos de fatura só apontam para pessoas e cartões do próprio casal.
-- Antes, as policies de INSERT conferiam apenas o couple_id da linha.

CREATE OR REPLACE FUNCTION public.is_couple_member(_profile_id uuid, _couple_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT _couple_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.profiles WHERE id = _profile_id AND couple_id = _couple_id
  )
$$;

CREATE OR REPLACE FUNCTION public.is_couple_card(_card_id uuid, _couple_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT _couple_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.cards WHERE id = _card_id AND couple_id = _couple_id
  )
$$;

REVOKE ALL ON FUNCTION public.is_couple_member(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_couple_card(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_couple_member(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_couple_card(uuid, uuid) TO authenticated;

DROP POLICY IF EXISTS "Couple members can create settlements" ON public.settlements;
CREATE POLICY "Couple members can create settlements"
  ON public.settlements FOR INSERT TO authenticated
  WITH CHECK (
    couple_id = public.get_my_couple_id()
    AND created_by = auth.uid()
    AND public.is_couple_member(payer_id, couple_id)
    AND public.is_couple_member(receiver_id, couple_id)
  );

DROP POLICY IF EXISTS "Couple members can create card payments" ON public.card_payments;
CREATE POLICY "Couple members can create card payments"
  ON public.card_payments FOR INSERT TO authenticated
  WITH CHECK (
    couple_id = public.get_my_couple_id()
    AND paid_by = auth.uid()
    AND public.is_couple_card(card_id, couple_id)
  );
