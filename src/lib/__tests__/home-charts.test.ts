import { describe, expect, it } from "vitest";

import { balanceSeries, expensesByCategory, smoothPath } from "@/lib/home-charts";

const tx = (date: string, amount: number, type = "Débito", category = "Alimentação") => ({
  date,
  amount,
  type,
  category,
});

describe("balanceSeries (saldo no fim de cada mês, mesma soma do Saldo Total)", () => {
  const now = new Date(2026, 11, 20); // 20/12/2026

  it("acumula os lançamentos até o fim de cada mês", () => {
    const series = balanceSeries(
      [tx("2026-10-05", 1000, "Entrada"), tx("2026-11-10", -300), tx("2026-12-01", -200), tx("2026-12-15", 50, "Entrada")],
      3,
      now,
    );
    expect(series.map((p) => p.key)).toEqual(["2026-10", "2026-11", "2026-12"]);
    expect(series.map((p) => p.value)).toEqual([1000, 700, 550]);
  });

  it("inclui o que veio antes do período no primeiro ponto", () => {
    const series = balanceSeries([tx("2025-01-01", 500, "Entrada"), tx("2026-12-02", -100)], 2, now);
    expect(series.map((p) => p.value)).toEqual([500, 400]);
  });

  it("o último ponto é igual ao Saldo Total quando nada é futuro", () => {
    const all = [tx("2026-06-01", 2000, "Entrada"), tx("2026-09-09", -750), tx("2026-12-19", -125.5)];
    const total = all.reduce((acc, t) => acc + t.amount, 0);
    const series = balanceSeries(all, 6, now);
    expect(series.at(-1)!.value).toBeCloseTo(total);
  });

  it("o último ponto inclui lançamentos com data em mês futuro (igual ao Saldo Total)", () => {
    const all = [tx("2026-11-01", 3000, "Entrada"), tx("2026-12-10", -400), tx("2027-02-05", -900)];
    const total = all.reduce((acc, t) => acc + t.amount, 0);
    const series = balanceSeries(all, 3, now);
    expect(series.at(-1)!.value).toBeCloseTo(total);
    expect(series.map((p) => p.value)).toEqual([0, 3000, 1700]);
  });

  it("ignora lançamento sem data ou sem valor", () => {
    const series = balanceSeries([{ date: "", amount: 10, type: "Entrada", category: "x" }, tx("2026-12-01", NaN)], 1, now);
    expect(series.map((p) => p.value)).toEqual([0]);
  });

  it("rótulos curtos em português", () => {
    expect(balanceSeries([], 2, now).map((p) => p.label)).toEqual(["nov", "dez"]);
  });
});

describe("expensesByCategory (os mesmos tipos de gasto dos Débitos do mês)", () => {
  const from = new Date(2026, 11, 1);
  const to = new Date(2026, 11, 31);

  it("soma só gastos do período, por categoria, do maior para o menor", () => {
    const slices = expensesByCategory(
      [
        tx("2026-12-02", -100, "Débito", "Alimentação"),
        tx("2026-12-03", -300, "Crédito", "Moradia"),
        tx("2026-12-04", -50, "Saída", "Alimentação"),
        tx("2026-12-05", 9000, "Entrada", "Salário"),
        tx("2026-11-30", -999, "Débito", "Lazer"),
      ],
      from,
      to,
    );
    expect(slices).toEqual([
      { label: "Moradia", value: 300 },
      { label: "Alimentação", value: 150 },
    ]);
  });

  it("junta o que passa de 4 categorias em Outras", () => {
    const cats = ["A", "B", "C", "D", "E", "F"];
    const slices = expensesByCategory(
      cats.map((c, i) => tx(`2026-12-0${i + 1}`, -(60 - i * 10), "Débito", c)),
      from,
      to,
    );
    expect(slices.map((s) => s.label)).toEqual(["A", "B", "C", "D", "Outras"]);
    expect(slices.at(-1)!.value).toBe(20 + 10);
  });

  it("vazio quando não há gasto", () => {
    expect(expensesByCategory([tx("2026-12-05", 100, "Entrada")], from, to)).toEqual([]);
  });
});

describe("smoothPath", () => {
  it("começa no primeiro ponto e termina no último", () => {
    const d = smoothPath([
      [0, 10],
      [50, 0],
      [100, 5],
    ]);
    expect(d.startsWith("M0,10")).toBe(true);
    expect(d.endsWith("100,5")).toBe(true);
  });

  it("não sai do intervalo dos pontos (sem ondas falsas)", () => {
    const d = smoothPath([
      [0, 10],
      [10, 10],
      [20, 0],
      [30, 0],
    ]);
    const ys = [...d.matchAll(/-?\d+(?:\.\d+)?,(-?\d+(?:\.\d+)?)/g)].map((m) => Number(m[1]));
    expect(Math.max(...ys)).toBeLessThanOrEqual(10);
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(0);
  });

  it("vazio com menos de dois pontos", () => {
    expect(smoothPath([[0, 0]])).toBe("");
  });
});
