import { useQuery } from "@tanstack/react-query";

import type { Transaction } from "@/hooks/use-finance-store";
import { useProfile } from "@/hooks/use-profile";
import { supabase } from "@/integrations/supabase/client";

/**
 * Lançamentos do casal direto do banco (React Query), para qualquer tela.
 *
 * Antes, Relatórios e Exportar CSV liam só a memória local (Zustand), preenchida
 * quando alguém visitava Início ou Lançamentos antes: ao abrir a página direto (F5)
 * tudo vinha zerado. Mesma chave de cache de Lançamentos, então a busca é compartilhada.
 */
export function useCoupleTransactions() {
  const { profile } = useProfile();
  const coupleId = profile?.couple_id ?? null;

  return useQuery({
    queryKey: ["transactions", coupleId],
    queryFn: async (): Promise<Transaction[]> => {
      if (!coupleId) return [];
      const { data, error } = await supabase
        .from("transactions")
        .select("*, profiles!user_id(display_name, avatar_url)")
        .eq("couple_id", coupleId)
        .order("date", { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as Transaction[];
    },
    enabled: !!coupleId,
  });
}
