import { describe, expect, it } from "vitest";
import { addMonths, dueMonthFromBillingDate, invoiceMonth } from "@/lib/combinado";

// R9: a compra pesa no mês do vencimento da fatura. Compra no dia do fechamento ou depois
// vai para a fatura seguinte. Dia de fechamento que não existe no mês = último dia do mês.
describe("R9 · mês da fatura pelo vencimento", () => {
  describe("E7: cartão que fecha dia 25 e vence dia 05", () => {
    it.each([
      ["2026-11-24", "2026-12"],
      ["2026-11-30", "2027-01"],
      ["2026-12-10", "2027-01"],
      ["2026-12-24", "2027-01"],
      ["2026-12-25", "2027-02"], // dia do fechamento → fatura seguinte
      ["2026-12-26", "2027-02"],
    ])("compra em %s pesa em %s", (purchase, month) => {
      expect(invoiceMonth(purchase, 25, 5)).toBe(month);
    });
  });

  describe("vencimento no mesmo mês do fechamento (fecha 05, vence 15)", () => {
    it.each([
      ["2026-12-03", "2026-12"],
      ["2026-12-05", "2027-01"],
      ["2026-12-31", "2027-01"],
    ])("compra em %s pesa em %s", (purchase, month) => {
      expect(invoiceMonth(purchase, 5, 15)).toBe(month);
    });
  });

  it("vencimento no mesmo dia do fechamento conta como mês seguinte", () => {
    expect(invoiceMonth("2026-12-01", 10, 10)).toBe("2027-01");
  });

  describe("fechamento nos dias 29 a 31 em mês curto = último dia do mês", () => {
    it.each([
      // fecha 31, vence 10: em fevereiro/2027 o fechamento é dia 28
      { purchase: "2027-02-27", closing: 31, due: 10, month: "2027-03" },
      { purchase: "2027-02-28", closing: 31, due: 10, month: "2027-04" },
      // 2028 é bissexto: fevereiro tem 29
      { purchase: "2028-02-28", closing: 30, due: 10, month: "2028-03" },
      { purchase: "2028-02-29", closing: 30, due: 10, month: "2028-04" },
      // abril tem 30 dias
      { purchase: "2027-04-30", closing: 31, due: 8, month: "2027-06" },
      { purchase: "2027-04-29", closing: 31, due: 8, month: "2027-05" },
      // meses longos não mudam
      { purchase: "2027-03-30", closing: 31, due: 10, month: "2027-04" },
      { purchase: "2027-03-31", closing: 31, due: 10, month: "2027-05" },
    ])(
      "compra $purchase, fecha $closing, vence $due → $month",
      ({ purchase, closing, due, month }) => {
        expect(invoiceMonth(purchase, closing, due)).toBe(month);
      },
    );
  });

  it("parcelado: a 1ª parcela no mês da fatura, as demais nos meses seguintes", () => {
    const first = invoiceMonth("2026-12-10", 25, 5);
    expect([0, 1, 2].map((i) => addMonths(first, i))).toEqual(["2027-01", "2027-02", "2027-03"]);
  });

  it.each([
    ["dia de fechamento 0", "2026-12-10", 0, 5],
    ["dia de vencimento 32", "2026-12-10", 25, 32],
    ["dia quebrado", "2026-12-10", 2.5, 5],
    ["data inválida", "2026-02-30", 25, 5],
    ["formato errado", "10/12/2026", 25, 5],
  ])("recusa %s", (_label, purchase, closing, due) => {
    expect(() => invoiceMonth(purchase as string, closing as number, due as number)).toThrow(
      RangeError,
    );
  });
});

// Lançamentos antigos guardam billing_date = 1º dia do mês de FECHAMENTO (src/lib/billing-engine.ts).
describe("dueMonthFromBillingDate · converte o mês antigo (fechamento) para o vencimento", () => {
  it.each([
    { billing: "2026-12-01", closing: 25, due: 5, month: "2027-01" },
    { billing: "2026-12-01", closing: 5, due: 15, month: "2026-12" },
    { billing: "2026-12-01", closing: 10, due: 10, month: "2027-01" },
    { billing: "2027-11-01", closing: 28, due: 7, month: "2027-12" },
  ])("$billing, fecha $closing, vence $due → $month", ({ billing, closing, due, month }) => {
    expect(dueMonthFromBillingDate(billing, closing, due)).toBe(month);
  });
});

describe("addMonths", () => {
  it.each([
    ["2026-12", 1, "2027-01"],
    ["2026-12", 13, "2028-01"],
    ["2027-01", -1, "2026-12"],
    ["2027-03", 0, "2027-03"],
  ])("%s + %i = %s", (month, n, expected) => {
    expect(addMonths(month as string, n as number)).toBe(expected);
  });

  it("recusa mês inválido", () => {
    expect(() => addMonths("2026-13", 1)).toThrow(RangeError);
  });
});
