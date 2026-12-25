import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { fetchBrapiQuote, fetchCryptoQuote, fetchTreasuryQuote } from "@/services/api/finance";
import { useProfile } from "./use-profile";
import { consolidateAsset, type ConsolidatedAsset, type InvestmentLot } from "@/lib/portfolio";

export type { ConsolidatedAsset } from "@/lib/portfolio";

type Investment = InvestmentLot;

async function fetchMarketPrice(ticker: string, history: Investment[]): Promise<number | null> {
  const assetType = history[0]?.asset_type;
  try {
    if (assetType === "STOCK" || assetType === "FII") return await fetchBrapiQuote(ticker);
    if (assetType === "CRYPTO") return await fetchCryptoQuote(ticker);
    if (assetType === "FIXED_INCOME") {
      // Só busca o Tesouro se algum lote não tiver taxa própria.
      const needsQuote = history.some((inv) => !(Number(inv.custom_rate || 0) > 0));
      return needsQuote ? await fetchTreasuryQuote(ticker) : null;
    }
  } catch (err) {
    console.error("Erro ao buscar cotação para", ticker, err);
  }
  return null;
}

export function useInvestmentPortfolio() {
  const { profile } = useProfile();

  const query = useQuery({
    queryKey: ["investments", profile?.couple_id],
    enabled: !!profile?.couple_id,
    queryFn: async () => {
      const { data: rawInvestments, error } = await supabase
        .from("investments")
        .select("*")
        .eq("couple_id", profile!.couple_id)
        .order("created_at", { ascending: false });

      if (error) throw error;
      if (!rawInvestments) return [];

      // 1. Agrupa por ticker
      const grouped = rawInvestments.reduce(
        (acc, inv) => {
          const key = inv.ticker || "UNKNOWN";
          if (!acc[key]) {
            acc[key] = [];
          }
          acc[key].push(inv);
          return acc;
        },
        {} as Record<string, Investment[]>,
      );

      // 2. Busca a cotação de cada ticker e avalia lote por lote
      const now = new Date();
      const consolidated = await Promise.all(
        Object.entries(grouped).map(async ([ticker, history]) =>
          consolidateAsset(ticker, history, await fetchMarketPrice(ticker, history), now),
        ),
      );

      // Ordenar por valor atual (maior para menor)
      return consolidated.sort((a, b) => b.current_value - a.current_value);
    },
    staleTime: 1000 * 60 * 5,
    refetchInterval: 1000 * 60 * 5,
    throwOnError: false,
  });

  const consolidatedInvestments = query.data || [];

  const totalPatrimony = consolidatedInvestments.reduce(
    (sum, asset) => sum + asset.current_value,
    0,
  );
  const totalInvested = consolidatedInvestments.reduce(
    (sum, asset) => sum + asset.total_invested,
    0,
  );

  const totalProfitPercentage = totalInvested > 0 ? (totalPatrimony / totalInvested - 1) * 100 : 0;

  const topAsset = consolidatedInvestments.length > 0 ? consolidatedInvestments[0] : null;

  return {
    ...query,
    investments: consolidatedInvestments,
    totalPatrimony,
    totalInvested,
    totalProfitPercentage,
    topAsset,
  };
}
