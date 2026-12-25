import { useQuery } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import { COMBINADO_ENABLED } from "@/lib/features";
import {
  addMonths,
  computeFreeNow,
  computePlan,
  contributionsByPerson,
  planFromRow,
  sanitizeEntries,
  transactionsToEntries,
  type CardRow,
  type ContributionRow,
  type Entry,
  type FreeNowResult,
  type Plan,
  type ProposalRow,
  type TransactionRow,
} from "@/lib/combinado";
import { useProfile } from "./use-profile";

export type CombinadoData = {
  plan: Plan;
  result: FreeNowResult;
  /** Lançamentos já convertidos (o "De onde veio" lista por id). */
  entries: Entry[];
  /** Ids que vão para "Revisar": sem parte, ilegíveis ou pessoais de quem saiu do casal. */
  review: string[];
  /** Descrição de cada lançamento, por id (lista do "De onde veio"). */
  descriptions: Record<string, string>;
};

export type CombinadoStatus = "disabled" | "loading" | "error" | "no_plan" | "no_income" | "ready";

type QueryData = { status: "no_plan" | "no_income" | "ready"; data: CombinadoData | null };

const TX_COLUMNS =
  "id, amount, type, part, owner_id, responsible_id, date, billing_date, card_id, description, installment_index, installment_count";

/**
 * Livre de cada um no mês (Task 5). Só busca e converte; a conta é toda de computeFreeNow.
 * Busca dois meses antes e um depois: o cartão pesa no mês do vencimento (R9), e a faixa
 * "já usados do mês seguinte" precisa do próximo mês.
 */
export function useCombinado(month: string) {
  const { profile } = useProfile();
  const coupleId = profile?.couple_id;

  const query = useQuery({
    queryKey: ["combinado", coupleId, month],
    enabled: !!coupleId && COMBINADO_ENABLED,
    queryFn: async (): Promise<QueryData> => {
      const from = `${addMonths(month, -2)}-01`;
      const to = `${addMonths(month, 2)}-01`;
      const [planRes, couple, txs, cards, contribs] = await Promise.all([
        supabase.rpc("get_couple_plan_for_month", { p_month: `${month}-01` }),
        supabase.from("couples").select("created_by").eq("id", coupleId!).limit(1),
        (supabase.from("transactions") as any)
          .select(TX_COLUMNS)
          .eq("couple_id", coupleId!)
          // Lançamento antigo sem billing_date: usa a data da compra.
          .or(
            `and(billing_date.gte.${from},billing_date.lt.${to}),and(billing_date.is.null,date.gte.${from},date.lt.${to})`,
          ),
        (supabase.from("cards") as any).select("id, closing_day, due_day").eq("couple_id", coupleId!),
        (supabase.from("goal_contributions") as any)
          .select("contributor_id, amount, date")
          .eq("couple_id", coupleId!)
          .gte("date", `${month}-01`)
          .lt("date", `${addMonths(month, 1)}-01`),
      ]);
      for (const r of [planRes, couple, txs, cards, contribs]) if (r.error) throw r.error;

      const row = ((planRes.data as ProposalRow[] | null) ?? [])[0];
      if (!row) return { status: "no_plan", data: null };
      const creatorId = (couple.data as { created_by: string | null }[] | null)?.[0]?.created_by;
      const plan = planFromRow(row, creatorId);
      if (computePlan(plan).status === "no_income") return { status: "no_income", data: null };

      const rows = (txs.data ?? []) as TransactionRow[];
      const descriptions = Object.fromEntries(rows.map((r) => [r.id, r.description]));
      const converted = transactionsToEntries(rows, (cards.data ?? []) as CardRow[]);
      const clean = sanitizeEntries(converted.entries, plan.people);
      const result = computeFreeNow({
        plan,
        month,
        entries: clean.entries,
        contributions: contributionsByPerson((contribs.data ?? []) as ContributionRow[], month, plan.people),
      });
      return {
        status: "ready",
        data: {
          plan,
          result,
          entries: clean.entries,
          // Só o que pesa neste mês (a busca traz meses vizinhos); mês ilegível entra, para não sumir.
          review: [
            ...converted.review.filter((id) => {
              const m = converted.reviewMonths[id];
              return m === null || m === month;
            }),
            ...clean.review.filter((id) => converted.entries.find((e) => e.id === id)?.month === month),
          ],
          descriptions,
        },
      };
    },
  });

  const status: CombinadoStatus = !COMBINADO_ENABLED
    ? "disabled"
    : query.isError
      ? "error"
      : query.data
        ? query.data.status
        : "loading";

  return { status, data: query.data?.data ?? null, error: query.error, refetch: query.refetch };
}
