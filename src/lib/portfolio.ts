import { differenceInCalendarDays } from "date-fns";
import type { Database } from "@/integrations/supabase/types";
import { parseLocalDate } from "@/lib/dates";
import {
  getDefaultInvestmentBehaviorByAssetType,
  type InvestmentBehavior,
} from "@/lib/investment-behavior";

export type InvestmentLot = Database["public"]["Tables"]["investments"]["Row"];

export type ConsolidatedAsset = {
  id: string; // Usado como key do React (o ticker)
  ticker: string;
  asset_type: "STOCK" | "FII" | "CRYPTO" | "FIXED_INCOME" | "OTHER";
  investment_behavior: InvestmentBehavior;
  total_quantity: number;
  average_price: number;
  total_invested: number;
  current_price: number;
  current_value: number;
  profit_loss_value: number;
  profit_loss_percentage: number;
  /** Cotação de mercado (Brapi, CoinGecko ou Tesouro); null quando não houve cotação. */
  market_price?: number | null;
  history: InvestmentLot[];
};

/** Duração média de um mês em dias (365,25 / 12). */
const DAYS_PER_MONTH = 365.25 / 12;

/**
 * Valor atual de uma aplicação de renda fixa com taxa mensal composta,
 * proporcional aos dias corridos desde a compra (não à virada do mês).
 */
export function fixedIncomeValue(
  principal: number,
  purchaseDate: string | null | undefined,
  monthlyRatePercentage: number,
  now: Date = new Date(),
): number {
  if (!purchaseDate) return principal;
  const start = parseLocalDate(purchaseDate);
  if (isNaN(start.getTime())) return principal;

  const days = differenceInCalendarDays(now, start);
  if (days <= 0 || !(monthlyRatePercentage > 0)) return principal;

  return principal * Math.pow(1 + monthlyRatePercentage / 100, days / DAYS_PER_MONTH);
}

function lotNumbers(inv: InvestmentLot) {
  const quantity = Number(inv.quantity || 0);
  const price = Number(inv.average_price || 0);
  return { quantity, price, invested: quantity * price, rate: Number(inv.custom_rate || 0) };
}

/**
 * Consolida os lotes de um mesmo ticker.
 * Renda fixa com taxa: cada lote rende com a própria taxa e data de compra.
 * Renda fixa sem taxa e demais ativos: usam a cotação de mercado, ou o preço pago.
 */
export function consolidateAsset(
  ticker: string,
  history: InvestmentLot[],
  marketPrice: number | null,
  now: Date = new Date(),
): ConsolidatedAsset {
  const asset_type = (history[0]?.asset_type ?? "OTHER") as ConsolidatedAsset["asset_type"];
  const investment_behavior =
    history[0]?.investment_behavior || getDefaultInvestmentBehaviorByAssetType(asset_type);

  let total_quantity = 0;
  let total_invested = 0;
  let current_value = 0;

  for (const inv of history) {
    const { quantity, price, invested, rate } = lotNumbers(inv);
    total_quantity += quantity;
    total_invested += invested;

    if (asset_type === "FIXED_INCOME" && rate > 0) {
      current_value += fixedIncomeValue(invested, inv.purchase_date, rate, now);
    } else {
      current_value += quantity * (marketPrice ?? price);
    }
  }

  const average_price = total_quantity > 0 ? total_invested / total_quantity : 0;
  const current_price = total_quantity > 0 ? current_value / total_quantity : 0;
  const profit_loss_value = current_value - total_invested;
  const profit_loss_percentage = total_invested > 0 ? (profit_loss_value / total_invested) * 100 : 0;

  return {
    id: ticker,
    ticker,
    asset_type,
    investment_behavior,
    total_quantity,
    average_price,
    total_invested,
    current_price,
    current_value,
    profit_loss_value,
    profit_loss_percentage,
    market_price: marketPrice,
    history,
  };
}

/** Recalcula um ativo já consolidado depois de mudar seus lotes, mantendo a cotação conhecida. */
export function reconsolidate(
  asset: ConsolidatedAsset,
  history: InvestmentLot[],
  now: Date = new Date(),
): ConsolidatedAsset {
  const marketPrice =
    asset.market_price !== undefined
      ? asset.market_price
      : asset.asset_type !== "FIXED_INCOME"
        ? asset.current_price
        : null;
  return consolidateAsset(asset.ticker, history, marketPrice, now);
}

/** Inclusão otimista de um lote novo no cache da carteira (lista de ativos consolidados). */
export function addLotToPortfolio(
  old: ConsolidatedAsset[] | undefined | unknown,
  newLot: InvestmentLot,
  now: Date = new Date(),
): ConsolidatedAsset[] {
  const list = Array.isArray(old) ? (old as ConsolidatedAsset[]) : [];
  const ticker = newLot.ticker || "UNKNOWN";
  const existing = list.find((a) => a.ticker === ticker && Array.isArray(a.history));

  if (existing) {
    return list.map((a) => (a === existing ? reconsolidate(a, [newLot, ...a.history], now) : a));
  }
  return [consolidateAsset(ticker, [newLot], null, now), ...list];
}
