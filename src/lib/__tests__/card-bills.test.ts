import { describe, expect, it } from "vitest";

import {
  billMonths,
  billTotal,
  billingMonthOf,
  installmentLabel,
  limitUsed,
  usagePercent,
} from "@/lib/card-bills";

const card = { id: "k1", closing_day: 10 };
const tx = (over: Record<string, unknown>) => ({
  card_id: "k1",
  date: "2026-12-05",
  amount: -100,
  billing_date: null as string | null,
  description: "Compra",
  ...over,
});

describe("billingMonthOf", () => {
  it("compra antes do fechamento cai na fatura do mês", () => {
    expect(billingMonthOf(tx({ date: "2026-12-05" }), 10)).toBe("2026-12-01");
  });
  it("compra no dia do fechamento ou depois vai para o mês seguinte", () => {
    expect(billingMonthOf(tx({ date: "2026-12-10" }), 10)).toBe("2027-01-01");
  });
  it("parcelas futuras usam o billing_date gravado (não caem todas no primeiro mês)", () => {
    expect(billingMonthOf(tx({ date: "2026-12-05", billing_date: "2027-03-01" }), 10)).toBe("2027-03-01");
  });
  it("billing_date antigo anterior ao fechamento real é ignorado", () => {
    expect(billingMonthOf(tx({ date: "2026-12-15", billing_date: "2026-12-01" }), 10)).toBe("2027-01-01");
  });
});

describe("billTotal", () => {
  it("estorno desconta da fatura em vez de somar", () => {
    const txs = [tx({ amount: -300 }), tx({ amount: 50, description: "Estorno" })];
    expect(billTotal(txs, card, "2026-12-01")).toBe(250);
  });
  it("só conta o cartão e o mês pedidos", () => {
    const txs = [tx({}), tx({ card_id: "k2" }), tx({ date: "2026-12-20" })];
    expect(billTotal(txs, card, "2026-12-01")).toBe(100);
  });
  it("soma em centavos, sem erro de ponto flutuante", () => {
    const txs = [tx({ amount: -0.1 }), tx({ amount: -0.2 })];
    expect(billTotal(txs, card, "2026-12-01")).toBe(0.3);
  });
});

describe("limitUsed", () => {
  it("conta a fatura do mês e as parcelas futuras, não as faturas passadas nem as pagas", () => {
    const txs = [
      tx({ date: "2026-11-05", amount: -999 }), // fatura de novembro (passada)
      tx({ amount: -100 }), // dezembro
      tx({ billing_date: "2027-01-01", amount: -100 }),
      tx({ billing_date: "2027-02-01", amount: -100 }),
    ];
    expect(limitUsed(txs, card, "2026-12-01", new Set())).toBe(300);
    expect(limitUsed(txs, card, "2026-12-01", new Set(["2026-12-01"]))).toBe(200);
  });
  it("fatura só com estorno não deixa o limite negativo", () => {
    expect(limitUsed([tx({ amount: 80 })], card, "2026-12-01", new Set())).toBe(0);
  });
});

describe("usagePercent", () => {
  it("limite zero ou vazio não vira Infinity nem NaN", () => {
    expect(usagePercent(100, 0)).toBe(0);
    expect(usagePercent(0, 0)).toBe(0);
    expect(usagePercent(100, Number.NaN)).toBe(0);
  });
  it("percentual normal, sem passar de 100", () => {
    expect(usagePercent(250, 1000)).toBe(25);
    expect(usagePercent(1500, 1000)).toBe(100);
  });
});

describe("billMonths", () => {
  it("mês atual, 2 anteriores e meses futuros com lançamento, do mais novo ao mais antigo", () => {
    const txs = [tx({ billing_date: "2027-02-01" }), tx({ card_id: null, billing_date: "2027-05-01" })];
    expect(billMonths(txs, [card], "2026-12-01")).toEqual([
      "2027-02-01",
      "2026-12-01",
      "2026-11-01",
      "2026-10-01",
    ]);
  });
});

describe("installmentLabel", () => {
  it("usa as colunas de parcela quando existem", () => {
    expect(installmentLabel({ installment_index: 2, installment_count: 10, description: "Sofá" })).toBe("2/10");
  });
  it("lê a parcela do texto (3/12) dos lançamentos antigos", () => {
    expect(installmentLabel({ description: "TV (3/12)" })).toBe("3/12");
  });
  it("à vista mostra 1/1", () => {
    expect(installmentLabel({ description: "Mercado" })).toBe("1/1");
  });
});
