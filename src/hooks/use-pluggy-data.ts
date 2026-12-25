import { useQuery } from "@tanstack/react-query";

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
          "id, item_id, owner_id, type, subtype, name, number_last4, balance, currency_code, credit_limit, available_credit_limit, bill_due_date",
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
