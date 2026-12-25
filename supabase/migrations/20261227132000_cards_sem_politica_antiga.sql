-- cards: remove as políticas que vieram de credit_cards na renomeação.
-- Como políticas permissivas somam por OR, "Users can manage their own credit cards" deixava
-- o dono gravar o cartão com o couple_id de outro casal (ou sem casal).
-- Ficam só as políticas por casal criadas em 20260606210852.
-- Cartões antigos sem couple_id deixam de aparecer até serem ligados a um casal.

DROP POLICY IF EXISTS "Users can manage their own credit cards" ON public.cards;
DROP POLICY IF EXISTS "Users can view partner's credit cards" ON public.cards;
