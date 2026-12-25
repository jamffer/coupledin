import { useMutation, useQueryClient, useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useProfile } from "./use-profile";
import type { CoupleSettings } from "@/lib/settlement";

export function useCoupleSettings() {
  const { profile } = useProfile();
  const queryClient = useQueryClient();

  const { data: settings, isLoading } = useQuery({
    queryKey: ["coupleSettings", profile?.couple_id],
    queryFn: async () => {
      if (!profile?.couple_id) return null;
      const { data, error } = await supabase
        .from("couples")
        .select("settings")
        .eq("id", profile.couple_id)
        .single();
      
      if (error) throw error;
      return ((data?.settings as CoupleSettings) || { divisionModel: "proportional" }) as NonNullable<CoupleSettings>;
    },
    enabled: !!profile?.couple_id,
  });

  const updateSettingsMutation = useMutation({
    mutationFn: async (newSettings: NonNullable<CoupleSettings>) => {
      if (!profile?.couple_id) throw new Error("Espaço do casal não encontrado.");
      // Gravar antes da leitura apagaria o que o casal já configurou.
      if (!settings) throw new Error("As configurações do casal ainda não carregaram. Tente de novo.");
      // .single() transforma "nenhuma linha alterada" em erro.
      const { error } = await supabase
        .from("couples")
        .update({ settings: newSettings } as any)
        .eq("id", profile.couple_id)
        .select("id")
        .single();
      
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["coupleSettings", profile?.couple_id] });
      toast.success("Configurações atualizadas com sucesso!");
    },
    onError: (error: any) => {
      toast.error("Não foi possível salvar. Tente novamente.");
      console.error(error);
    }
  });

  return {
    settings,
    isLoading,
    useUpdateCoupleSettings: updateSettingsMutation
  };
}
