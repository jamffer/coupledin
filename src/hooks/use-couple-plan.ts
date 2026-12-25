import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useProfile } from "./use-profile";
import { COMBINADO_ENABLED } from "@/lib/features";
import {
  describeProposal,
  monthInSaoPaulo,
  resendProposalArgs,
  translateCombinadoError,
  type ProposalRow,
  type ProposalView,
} from "@/lib/combinado";

export type CouplePlanRow = ProposalRow & { couple_id: string };

export type ProposeInput = {
  /** "YYYY-MM" */
  startsMonth: string;
  model: ProposalRow["model"];
  fixed: number;
  daily: number;
  future: number;
  /** Centavos por id de perfil, exatamente os dois membros. */
  incomes: Record<string, number>;
};

type PlanData = {
  plan: CouplePlanRow | null;
  upcoming: CouplePlanRow | null;
  pending: CouplePlanRow | null;
  creatorId: string | null;
};

// Pode haver dois planos ativos (o deste mês e um aceito para um mês seguinte):
// o que vale vem de get_couple_plan_for_month, nunca de status = 'active' com uma linha só.
export function useCouplePlan() {
  const { profile } = useProfile();
  const queryClient = useQueryClient();
  const coupleId = profile?.couple_id;
  const currentMonth = monthInSaoPaulo(new Date());
  const firstDay = `${currentMonth}-01`;
  const queryKey = ["couplePlan", coupleId, currentMonth];

  const query = useQuery({
    queryKey,
    // Chave desligada: nada consulta couple_plans (a tabela pode não existir no banco real).
    enabled: !!coupleId && COMBINADO_ENABLED,
    queryFn: async (): Promise<PlanData> => {
      const [current, upcoming, pending, couple] = await Promise.all([
        supabase.rpc("get_couple_plan_for_month", { p_month: firstDay }),
        supabase
          .from("couple_plans")
          .select("*")
          .eq("couple_id", coupleId!)
          .eq("status", "active")
          .gt("starts_month", firstDay)
          .order("starts_month", { ascending: true })
          .limit(1),
        supabase
          .from("couple_plans")
          .select("*")
          .eq("couple_id", coupleId!)
          .eq("status", "proposed")
          .limit(1),
        // Quem criou o espaço fica com o centavo do arredondamento (R22).
        supabase.from("couples").select("created_by").eq("id", coupleId!).limit(1),
      ]);
      for (const result of [current, upcoming, pending, couple]) if (result.error) throw result.error;
      const first = (rows: unknown) =>
        ((rows as CouplePlanRow[] | null)?.[0] ?? null) as CouplePlanRow | null;
      return {
        plan: first(current.data),
        upcoming: first(upcoming.data),
        pending: first(pending.data),
        creatorId: (couple.data as { created_by: string | null }[] | null)?.[0]?.created_by ?? null,
      };
    },
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["couplePlan", coupleId] });
  const onError = (error: unknown) => {
    console.error(error);
    toast.error(translateCombinadoError(error));
  };
  const call = async (name: string, args: Record<string, unknown>) => {
    const { error } = await (supabase.rpc as any)(name, args);
    if (error) throw error;
  };

  const propose = useMutation({
    mutationFn: (input: ProposeInput) =>
      call("propose_couple_plan", {
        p_starts_month: `${input.startsMonth}-01`,
        p_model: input.model,
        p_fixed_cents: input.fixed,
        p_daily_cents: input.daily,
        p_future_cents: input.future,
        p_incomes: input.incomes,
      }),
    onSuccess: () => {
      refresh();
      toast.success("Proposta enviada. Agora seu par precisa aceitar.");
    },
    onError,
  });

  const accept = useMutation({
    mutationFn: (planId: string) => call("accept_couple_plan", { p_plan_id: planId }),
    onSuccess: () => {
      refresh();
      // Plano do mês atual também atualiza couples.settings (acerto antigo).
      queryClient.invalidateQueries({ queryKey: ["coupleSettings", coupleId] });
      toast.success("Combinado aceito!");
    },
    onError,
  });

  // Recusar, cancelar a própria proposta ou dispensar uma proposta vencida.
  const reject = useMutation({
    mutationFn: (planId: string) => call("reject_couple_plan", { p_plan_id: planId }),
    onSuccess: () => {
      refresh();
      toast.success("Proposta retirada.");
    },
    onError,
  });

  // Proposta vencida: os mesmos valores, valendo a partir deste mês.
  const resend = useMutation({
    mutationFn: () => {
      const pending = query.data?.pending;
      if (!pending) throw new Error("plan not found");
      return call("propose_couple_plan", resendProposalArgs(pending, monthInSaoPaulo(new Date())));
    },
    onSuccess: () => {
      refresh();
      toast.success("Proposta reenviada para este mês.");
    },
    onError,
  });

  const proposal: ProposalView = profile?.id
    ? describeProposal(query.data?.pending ?? null, profile.id, currentMonth)
    : { kind: "none" };

  return {
    currentMonth,
    plan: query.data?.plan ?? null,
    upcoming: query.data?.upcoming ?? null,
    creatorId: query.data?.creatorId ?? null,
    proposal,
    refetch: query.refetch,
    isLoading: query.isLoading,
    error: query.error,
    propose,
    accept,
    reject,
    resend,
  };
}
