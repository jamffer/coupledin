-- Endurece funções apontadas pelo verificador de segurança do Supabase.
--
-- get_active_transaction_months rodava como SECURITY DEFINER e aceitava qualquer
-- _couple_id, inclusive sem login: qualquer pessoa podia listar os meses com
-- movimentação de outro casal. Agora roda com as permissões de quem chama
-- (SECURITY INVOKER), então a RLS de transactions limita ao próprio casal.
CREATE OR REPLACE FUNCTION public.get_active_transaction_months(_couple_id uuid)
RETURNS TABLE (year int, month int)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
    SELECT
      EXTRACT(YEAR FROM t.date::date)::int AS year,
      EXTRACT(MONTH FROM t.date::date)::int AS month
    FROM public.transactions t
    WHERE t.couple_id = _couple_id
    GROUP BY 1, 2
    ORDER BY 1 DESC, 2 DESC;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.get_active_transaction_months(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_active_transaction_months(uuid) TO authenticated;

-- handle_new_user é a função do gatilho que cria o perfil no cadastro. Ela não deve
-- ser chamável pela API e precisa de search_path fixo.
ALTER FUNCTION public.handle_new_user() SET search_path = public;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
