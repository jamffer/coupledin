import { calculateBillingMonth } from "@/lib/billing-engine";

type BillingInput = {
  /** Data da compra, YYYY-MM-DD. */
  date: string;
  /** Dia de fechamento do cartão; null quando não é compra no crédito. */
  closingDay: number | null | undefined;
};

/** Mês de cobrança pela regra normal: fatura do cartão, ou o mês da própria data. */
export function baseBillingDate({ date, closingDay }: BillingInput): string {
  return closingDay ? calculateBillingMonth(date, closingDay) : `${date.slice(0, 7)}-01`;
}

function monthIndex(isoDate: string): number {
  const [year, month] = isoDate.slice(0, 7).split("-").map(Number);
  return year * 12 + (month - 1);
}

function fromMonthIndex(index: number): string {
  const year = Math.floor(index / 12);
  const month = (index % 12) + 1;
  return `${year}-${String(month).padStart(2, "0")}-01`;
}

/**
 * Mês de cobrança ao editar um lançamento.
 *
 * Todas as parcelas guardam a mesma data de compra; o que diferencia a 3/10 da
 * 1/10 é o billing_date, alguns meses depois. Recalcular só pela data levaria
 * toda parcela editada para o mês da 1ª (defeito D2). Aqui mantemos a distância
 * que a parcela já tinha da regra normal e só movemos a base se a data ou o
 * cartão mudarem.
 */
export function billingDateForEdit(
  original: BillingInput & { billing_date?: string | null },
  next: BillingInput,
): string {
  const nextBase = baseBillingDate(next);
  if (!original.billing_date) return nextBase;
  const offset = monthIndex(original.billing_date) - monthIndex(baseBillingDate(original));
  return fromMonthIndex(monthIndex(nextBase) + offset);
}
