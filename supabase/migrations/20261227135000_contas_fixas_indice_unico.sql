-- Contas fixas: o app gera a conta do mês com
--   upsert(..., { onConflict: "recurrence_parent_id,generated_for_month", ignoreDuplicates: true }),
-- que o PostgREST envia como INSERT ... ON CONFLICT (recurrence_parent_id, generated_for_month) DO NOTHING,
-- sem WHERE. O índice antigo era parcial (WHERE ... IS NOT NULL) e o Postgres recusava a instrução
-- com 42P10, então nenhuma conta fixa era gerada.
--
-- Índice único comum: NULLs continuam distintos, então lançamentos comuns (NULL, NULL) não colidem.
-- Não há duplicados a limpar: o índice parcial já garantia uma linha por (conta fixa, mês) quando os
-- dois campos estão preenchidos, e as linhas com algum NULL não colidem no índice novo.
--
-- Rollback: recriar o índice com
--   WHERE recurrence_parent_id IS NOT NULL AND generated_for_month IS NOT NULL.

CREATE UNIQUE INDEX transactions_recurring_month_unique_new
  ON public.transactions (recurrence_parent_id, generated_for_month);

DROP INDEX IF EXISTS public.transactions_recurring_month_unique;

ALTER INDEX public.transactions_recurring_month_unique_new
  RENAME TO transactions_recurring_month_unique;
