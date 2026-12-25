import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useProfile } from "./use-profile";
import { requireRows } from "@/lib/db-result";
import { ConsolidatedAsset } from "./use-investment-portfolio";
import { reconsolidate } from "@/lib/portfolio";
import { toPtBrErrorMessage } from "@/lib/error-messages";
import { toast } from "sonner";
import { InvestmentBehavior } from "@/lib/investment-behavior";

interface UpdatePayload {
  id: string;
  quantity: number;
  average_price: number;
  custom_rate: number;
  investment_behavior: InvestmentBehavior;
  ticker?: string;
}

export function useUpdateInvestment() {
  const { profile } = useProfile();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: UpdatePayload) => {
      if (!profile?.couple_id) throw new Error("Espaço do casal não encontrado.");

      const { data, error } = await supabase
        .from("investments")
        .update({
          quantity: payload.quantity,
          average_price: payload.average_price,
          custom_rate: payload.custom_rate,
          investment_behavior: payload.investment_behavior,
          updated_at: new Date().toISOString(),
        })
        .eq("id", payload.id)
        .eq("couple_id", profile.couple_id)
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onMutate: async (updatedAsset) => {
      const queryKey = ["investments", profile?.couple_id];
      await queryClient.cancelQueries({ queryKey });

      const previousInvestments = queryClient.getQueryData<ConsolidatedAsset[]>(queryKey);

      if (previousInvestments && updatedAsset.ticker) {
        queryClient.setQueryData(queryKey, (old: ConsolidatedAsset[]) => {
          return old.map((asset) => {
            if (asset.ticker === updatedAsset.ticker) {
              // Atualiza o histórico
              const newHistory = asset.history.map((inv) => {
                if (inv.id === updatedAsset.id) {
                  return {
                    ...inv,
                    quantity: updatedAsset.quantity,
                    average_price: updatedAsset.average_price,
                    custom_rate: updatedAsset.custom_rate,
                    investment_behavior: updatedAsset.investment_behavior,
                  };
                }
                return inv;
              });

              return {
                ...reconsolidate(asset, newHistory),
                investment_behavior: updatedAsset.investment_behavior,
              };
            }
            return asset;
          });
        });
      }

      return { previousInvestments };
    },
    onError: (err, newAsset, context) => {
      if (context?.previousInvestments) {
        queryClient.setQueryData(["investments", profile?.couple_id], context.previousInvestments);
      }
      toast.error("Erro ao atualizar ativo", { description: toPtBrErrorMessage(err, "Tente de novo em instantes.") });
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["investments", profile?.couple_id] });
    },
    onSuccess: () => {
      toast.success("Aporte atualizado com sucesso!");
    },
  });
}

export function useDeleteInvestment() {
  const { profile } = useProfile();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, ticker }: { id: string; ticker: string }) => {
      if (!profile?.couple_id) throw new Error("Espaço do casal não encontrado.");

      const { data, error } = await supabase
        .from("investments")
        .delete()
        .eq("id", id)
        .eq("couple_id", profile.couple_id)
        .select("id");

      if (error) throw error;
      requireRows(data);
      return { id, ticker };
    },
    onMutate: async ({ id, ticker }) => {
      const queryKey = ["investments", profile?.couple_id];
      await queryClient.cancelQueries({ queryKey });

      const previousInvestments = queryClient.getQueryData<ConsolidatedAsset[]>(queryKey);

      if (previousInvestments) {
        queryClient.setQueryData(queryKey, (old: ConsolidatedAsset[]) => {
          return old
            .map((asset) => {
              if (asset.ticker === ticker) {
                const newHistory = asset.history.filter((inv) => inv.id !== id);

                if (newHistory.length === 0) {
                  return null; // Será filtrado no final
                }

                return reconsolidate(asset, newHistory);
              }
              return asset;
            })
            .filter(Boolean) as ConsolidatedAsset[];
        });
      }

      return { previousInvestments };
    },
    onError: (err, variables, context) => {
      if (context?.previousInvestments) {
        queryClient.setQueryData(["investments", profile?.couple_id], context.previousInvestments);
      }
      toast.error("Erro ao excluir ativo", { description: toPtBrErrorMessage(err, "Tente de novo em instantes.") });
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["investments", profile?.couple_id] });
    },
    onSuccess: () => {
      toast.success("Aporte removido da carteira!");
    },
  });
}
