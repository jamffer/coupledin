-- Quem criou o espaço do casal (R22, decisão 3 do CEO): a parte dessa pessoa é a
-- arredondada nas divisões; a outra fica com o restante.
--
-- Vem antes de couple_plans porque o aceite do plano confere a R6 com esse arredondamento.
-- Pode rodar de novo sem efeito (o teste reaplica para conferir o preenchimento).

-- DEFAULT auth.uid(): create_couple insere o casal com o login de quem chama,
-- então grava quem criou sem precisar reescrever a função.
ALTER TABLE public.couples
  ADD COLUMN IF NOT EXISTS created_by uuid DEFAULT auth.uid()
    REFERENCES public.profiles(id) ON DELETE SET NULL;

-- Casais que já existiam: o membro com o perfil mais antigo.
UPDATE public.couples c
   SET created_by = (
     SELECT p.id FROM public.profiles p
      WHERE p.couple_id = c.id
      ORDER BY p.created_at, p.id
      LIMIT 1)
 WHERE c.created_by IS NULL;

-- Só leitura. couples teve SELECT e UPDATE revogados e liberados por coluna
-- (20260606190238 e 20261226120000): coluna nova nasce sem acesso. Nunca UPDATE aqui.
GRANT SELECT (created_by) ON public.couples TO authenticated;
