import { isSameMonth } from "date-fns";
import { parseLocalDate } from "@/lib/dates";

export type ReportTransaction = {
  date: string;
  amount: number | null;
  category?: string | null;
  type?: string | null;
};

const EXPENSE_TYPES = new Set(["Saída", "Débito", "Crédito", "EXPENSE", "expense"]);
const INCOME_TYPES = new Set(["Entrada", "INCOME"]);

export function isExpenseTransaction(t: ReportTransaction): boolean {
  return EXPENSE_TYPES.has(t.type ?? "") || (t.amount || 0) < 0;
}

export function isIncomeTransaction(t: ReportTransaction): boolean {
  return INCOME_TYPES.has(t.type ?? "") || (t.amount || 0) > 0;
}

const toCents = (value: number) => Math.round(Math.abs(value || 0) * 100);

/**
 * Métricas do mês escolhido: gastos por categoria, total de gastos, renda,
 * taxa de poupança e categoria mais cara. Tudo olha só as transações do mês,
 * para não dividir gastos de vários meses pela renda de um mês só.
 */
export function monthlyReportMetrics(
  transactions: ReportTransaction[],
  month: Date,
  baseIncome: number,
) {
  const inMonth = transactions.filter((t) => isSameMonth(parseLocalDate(t.date), month));

  const categoryCents: Record<string, number> = {};
  let expenseCents = 0;
  let incomeCents = 0;

  for (const t of inMonth) {
    if (isExpenseTransaction(t)) {
      const cents = toCents(t.amount ?? 0);
      const category = t.category || "Sem categoria";
      categoryCents[category] = (categoryCents[category] || 0) + cents;
      expenseCents += cents;
    } else if (isIncomeTransaction(t)) {
      incomeCents += toCents(t.amount ?? 0);
    }
  }

  const categoryTotals = Object.entries(categoryCents)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 4)
    .map(([name, cents]) => [name, cents / 100] as [string, number]);

  const totalExpenses = expenseCents / 100;
  const totalIncome = incomeCents / 100;
  const incomeToUse = totalIncome > 0 ? totalIncome : baseIncome || 0;
  const savingsRate =
    incomeToUse > 0 ? Math.max(0, ((incomeToUse - totalExpenses) / incomeToUse) * 100) : 0;

  const mostExpensive =
    categoryTotals.length > 0
      ? { name: categoryTotals[0][0], amount: categoryTotals[0][1] }
      : { name: "N/A", amount: 0 };

  return { categoryTotals, totalExpenses, totalIncome, savingsRate, mostExpensive };
}
