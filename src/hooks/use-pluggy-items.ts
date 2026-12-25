import { useQuery } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import { useProfile } from "@/hooks/use-profile";

/** Conexões de banco do casal (só leitura; quem grava é o servidor). */
export function usePluggyItems(enabled = true) {
  const { profile } = useProfile();
  return useQuery({
    queryKey: ["pluggy-items", profile?.couple_id],
    queryFn: async () => {
      if (!profile?.couple_id) return [];
      const { data, error } = await supabase
        .from("pluggy_items")
        .select("id, item_id, connector_name, status, error_code, updated_at, data_synced_at")
        .eq("couple_id", profile.couple_id)
        .order("created_at");
      if (error) throw error;
      return data;
    },
    enabled: enabled && !!profile?.couple_id,
  });
}
