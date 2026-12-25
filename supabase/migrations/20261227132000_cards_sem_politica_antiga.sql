-- cards: remove as políticas que vieram de credit_cards na renomeação.
-- Como políticas permissivas somam por OR, "Users can manage their own credit cards" deixava
-- o dono gravar o cartão com o couple_id de outro casal (ou sem casal).
-- Ficam só as políticas por casal criadas em 20260606210852.

-- Antes de remover, liga cada cartão antigo sem couple_id ao casal atual do dono, para que ele
-- não suma da tela. Cartão de quem não tem casal continua sem casal (e só volta a aparecer
-- quando o dono entrar em um).
UPDATE public.cards c
SET couple_id = p.couple_id
FROM public.profiles p
WHERE c.couple_id IS NULL
  AND c.owner_id = p.id
  AND p.couple_id IS NOT NULL;

DROP POLICY IF EXISTS "Users can manage their own credit cards" ON public.cards;
DROP POLICY IF EXISTS "Users can view partner's credit cards" ON public.cards;
