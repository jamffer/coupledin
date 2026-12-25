import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import { useProfile } from "@/hooks/use-profile";

/** Contas e saldos lidos da Pluggy (só leitura; quem grava é o servidor). */
export function usePluggyAccounts(enabled = true) {
  const { profile } = useProfile();
  return useQuery({
    queryKey: ["pluggy-accounts", profile?.couple_id],
    queryFn: async () => {
      if (!profile?.couple_id) return [];
      const { data, error } = await supabase
        .from("pluggy_accounts")
        .select(
          "id, item_id, owner_id, type, subtype, name, number_last4, balance, currency_code, credit_limit, available_credit_limit, bill_due_date, card_id",
        )
        .eq("couple_id", profile.couple_id)
        .order("type")
        .order("name");
      if (error) throw error;
      return data;
    },
    enabled: enabled && !!profile?.couple_id,
  });
}

/** Investimentos lidos da Pluggy (só leitura). */
export function usePluggyInvestments(enabled = true) {
  const { profile } = useProfile();
  return useQuery({
    queryKey: ["pluggy-investments", profile?.couple_id],
    queryFn: async () => {
      if (!profile?.couple_id) return [];
      const { data, error } = await supabase
        .from("pluggy_investments")
        .select(
          "id, item_id, owner_id, name, code, type, subtype, balance, amount_profit, currency_code, status, due_date, institution, updated_at",
        )
        .eq("couple_id", profile.couple_id)
        .order("balance", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: enabled && !!profile?.couple_id,
  });
}

/** Cartões do app do casal (para ligar ao cartão do banco). */
export function useCoupleCards(enabled = true) {
  const { profile } = useProfile();
  return useQuery({
    queryKey: ["couple-cards-for-link", profile?.couple_id],
    queryFn: async () => {
      if (!profile?.couple_id) return [];
      const { data, error } = await supabase
        .from("cards")
        .select("id, name, last_four")
        .eq("couple_id", profile.couple_id)
        .order("name");
      if (error) throw error;
      return data;
    },
    enabled: enabled && !!profile?.couple_id,
  });
}

/** Liga (ou desliga, com cardId null) o cartão do banco a um cartão do app. */
export function useLinkPluggyCard() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ accountId, cardId }: { accountId: string; cardId: string | null }) => {
      const { error } = await supabase.rpc("link_pluggy_card", {
        p_account_id: accountId,
        p_card_id: cardId,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["pluggy-accounts"] });
      // Os itens pendentes desse cartão passam a ter o cartão do app.
      queryClient.invalidateQueries({ queryKey: ["import-inbox"] });
    },
  });
}
