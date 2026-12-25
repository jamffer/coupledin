import { format, parseISO, subMonths } from "date-fns";

import { calculateBillingMonth } from "@/lib/billing-engine";

/** Contas da aba Cartões: valor da fatura, limite usado, meses e parcela. */

export type BillTx = {
  card_id?: string | null;
  date: string;
  amount: number | string | null;
  billing_date?: string | null;
};

export type BillCard = { id: string; closing_day?: number | null };

const toCents = (v: number | string | null | undefined) => Math.round(Number(v || 0) * 100);

/**
 * Mês da fatura de um lançamento de cartão.
 * O fechamento do cartão decide o mês da compra; parcelas seguintes têm billing_date
 * mais adiante (gravado ao parcelar) e esse mês vale. Um billing_date antigo anterior
 * ao fechamento real é ignorado.
 */
export function billingMonthOf(tx: BillTx, closingDay: number | null | undefined): string {
  const computed = calculateBillingMonth(tx.date, closingDay || 31);
  const stored = tx.billing_date ? `${tx.billing_date.slice(0, 7)}-01` : null;
  return stored && stored > computed ? stored : computed;
}

/** Valor da fatura (positivo = a pagar). Estornos (valor positivo) descontam. */
export function billTotal(txs: readonly BillTx[], card: BillCard, month: string): number {
  let cents = 0;
  for (const tx of txs) {
    if (tx.card_id !== card.id) continue;
    if (billingMonthOf(tx, card.closing_day) !== month) continue;
    cents -= toCents(tx.amount);
  }
  return cents / 100;
}

/** Limite comprometido: fatura do mês atual e parcelas futuras, sem as faturas já pagas. */
export function limitUsed(
  txs: readonly BillTx[],
  card: BillCard,
  currentMonth: string,
  paidMonths: ReadonlySet<string>,
): number {
  const byMonth = new Map<string, number>();
  for (const tx of txs) {
    if (tx.card_id !== card.id) continue;
    const month = billingMonthOf(tx, card.closing_day);
    if (month < currentMonth || paidMonths.has(month)) continue;
    byMonth.set(month, (byMonth.get(month) || 0) - toCents(tx.amount));
  }
  let cents = 0;
  for (const value of byMonth.values()) cents += Math.max(0, value);
  return cents / 100;
}

/** Percentual do limite usado, de 0 a 100. Limite zero ou inválido mostra 0. */
export function usagePercent(used: number, limit: number): number {
  if (!Number.isFinite(limit) || limit <= 0 || !Number.isFinite(used)) return 0;
  return Math.min(100, Math.max(0, (used / limit) * 100));
}

/** Meses do seletor: mês atual, 2 anteriores e meses futuros com lançamento de cartão. */
export function billMonths(
  txs: readonly BillTx[],
  cards: readonly BillCard[],
  currentMonth: string,
): string[] {
  const base = parseISO(currentMonth);
  const months = new Set<string>([
    currentMonth,
    format(subMonths(base, 1), "yyyy-MM-01"),
    format(subMonths(base, 2), "yyyy-MM-01"),
  ]);
  const closingById = new Map(cards.map((c) => [c.id, c.closing_day]));
  for (const tx of txs) {
    if (!tx.card_id || !closingById.has(tx.card_id)) continue;
    const month = billingMonthOf(tx, closingById.get(tx.card_id));
    if (month > currentMonth) months.add(month);
  }
  return [...months].sort().reverse();
}

/** "2/10" das colunas de parcela, ou do texto "(2/10)" dos lançamentos antigos; à vista "1/1". */
export function installmentLabel(tx: {
  installment_index?: number | null;
  installment_count?: number | null;
  description?: string | null;
}): string {
  if (tx.installment_index && tx.installment_count) {
    return `${tx.installment_index}/${tx.installment_count}`;
  }
  const match = /\((\d+)\/(\d+)\)\s*$/.exec(tx.description || "");
  return match ? `${match[1]}/${match[2]}` : "1/1";
}
