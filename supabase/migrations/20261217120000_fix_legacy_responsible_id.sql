-- Corrige o "quem pagou" de lançamentos antigos.
--
-- A migration 20260621120000 preencheu responsible_id com user_id (quem CRIOU o
-- lançamento), mas em lançamentos antigos quem pagou estava apenas no texto
-- `responsible` (nome da pessoa). Quando um parceiro registrava um gasto pago
-- pelo outro, o acerto do mês atribuía o pagamento à pessoa errada.
--
-- Aqui, se o texto `responsible` coincide exatamente com o nome de UM membro do
-- casal e esse membro é diferente do responsible_id atual, o id é corrigido.
-- Nomes ambíguos (dois membros com o mesmo nome) ou genéricos ("Você",
-- "Parceiro(a)") não são alterados.

WITH matches AS (
  SELECT t.id AS transaction_id, min(p.id::text)::uuid AS profile_id
  FROM public.transactions t
  JOIN public.profiles p
    ON p.couple_id = t.couple_id
   AND lower(trim(p.display_name)) = lower(trim(t.responsible))
  GROUP BY t.id
  HAVING count(*) = 1
)
UPDATE public.transactions t
SET responsible_id = m.profile_id
FROM matches m
WHERE t.id = m.transaction_id
  AND t.responsible_id IS DISTINCT FROM m.profile_id;
