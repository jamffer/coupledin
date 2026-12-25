import { describe, expect, it } from "vitest";
import { monthlyReportMetrics, type ReportTransaction } from "../report-metrics";

const DEC = new Date(2026, 11, 25);

function tx(date: string, amount: number, category: string, type = ""): ReportTransaction {
  return { date, amount, category, type };
}

describe("monthlyReportMetrics", () => {
  const transactions = [
    tx("2026-12-01", 5000, "Salário", "INCOME"),
    tx("2026-12-05", -1200, "Moradia", "EXPENSE"),
    tx("2026-12-10", -300, "Mercado", "EXPENSE"),
    tx("2026-12-31", -200, "Mercado", "EXPENSE"),
    // meses anteriores não podem entrar na conta de dezembro
    tx("2026-11-30", -4000, "Viagem", "EXPENSE"),
    tx("2026-10-10", 5000, "Salário", "INCOME"),
  ];

  it("soma só os gastos do mês escolhido", () => {
    const m = monthlyReportMetrics(transactions, DEC, 0);
    expect(m.totalExpenses).toBeCloseTo(1700, 2);
    expect(m.totalIncome).toBeCloseTo(5000, 2);
  });

  it("categorias e a mais cara olham só o mês", () => {
    const m = monthlyReportMetrics(transactions, DEC, 0);
    expect(m.categoryTotals).toEqual([
      ["Moradia", 1200],
      ["Mercado", 500],
    ]);
    expect(m.mostExpensive).toEqual({ name: "Moradia", amount: 1200 });
  });

  it("taxa de poupança compara o mês com a renda do mês", () => {
    const m = monthlyReportMetrics(transactions, DEC, 0);
    expect(m.savingsRate).toBeCloseTo(66, 1);
  });

  it("sem entrada no mês usa a renda cadastrada do casal", () => {
    const onlyExpenses = [tx("2026-12-05", -1000, "Moradia", "EXPENSE")];
    expect(monthlyReportMetrics(onlyExpenses, DEC, 4000).savingsRate).toBeCloseTo(75, 1);
  });

  it("nunca fica negativa e mostra N/A quando não há gastos", () => {
    const m = monthlyReportMetrics([tx("2026-12-05", -9000, "Moradia", "EXPENSE")], DEC, 1000);
    expect(m.savingsRate).toBe(0);
    expect(monthlyReportMetrics([], DEC, 0).mostExpensive).toEqual({ name: "N/A", amount: 0 });
  });

  it("limita a 4 categorias e agrupa sem categoria", () => {
    const many = [
      tx("2026-12-01", -10, "A"),
      tx("2026-12-01", -20, "B"),
      tx("2026-12-01", -30, "C"),
      tx("2026-12-01", -40, "D"),
      tx("2026-12-01", -50, ""),
    ];
    const m = monthlyReportMetrics(many, DEC, 0);
    expect(m.categoryTotals.map(([name]) => name)).toEqual(["Sem categoria", "D", "C", "B"]);
    expect(m.totalExpenses).toBeCloseTo(150, 2);
  });
});
