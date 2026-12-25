// Revisão do QA (Tasks 0 e 1): datas e meses fora do formato não podem ser ignorados em
// silêncio. Um "YYYY-MM-DD" em `entry.month` sumia da soma e inflava o livre.
import { describe, expect, it } from "vitest";
import {
  computeFreeNow,
  planShares,
  plannedFixedForMonth,
  settlementTransfers,
  summarizeMonth,
} from "@/lib/combinado";
import { ANA, BETO, MONTH, basePlan, entry } from "./fixtures";

const PEOPLE = [ANA, BETO] as const;
const BAD_MONTHS = ["2026-12-01", "2026-13", "2026-1", "dez/2026", "", " 2026-12"];
const BAD_DATES = ["2026-12", "2026-02-30", "2026-12-32", "10/12/2026", "", "2026-12-10T10:00"];

describe("summarizeMonth · recusa mês e data fora do formato", () => {
  it.each(BAD_MONTHS)("recusa o mês pedido %j", (month) => {
    expect(() => summarizeMonth([], month, PEOPLE)).toThrow(RangeError);
  });

  it.each(BAD_MONTHS)("recusa entry.month %j em vez de ignorar o lançamento", (month) => {
    const e = entry({ part: "daily", amount: 1000, payer: ANA, month });
    expect(() => summarizeMonth([e], MONTH, PEOPLE)).toThrow(/mês/);
  });

  it.each(BAD_DATES)("recusa entry.purchaseDate %j", (purchaseDate) => {
    const e = entry({ part: "daily", amount: 1000, payer: ANA, purchaseDate });
    expect(() => summarizeMonth([e], MONTH, PEOPLE)).toThrow(/data/);
  });

  it("confere também lançamentos de outros meses (eles não podem esconder erro)", () => {
    const e = entry({ part: "daily", amount: 1000, payer: ANA, month: "2027-01", purchaseDate: "x" });
    expect(() => summarizeMonth([e], MONTH, PEOPLE)).toThrow(RangeError);
  });

  it("a mensagem diz qual lançamento está errado, em português", () => {
    const e = entry({ part: "daily", amount: 1000, payer: ANA, month: "2026-12-01" });
    expect(() => summarizeMonth([e], MONTH, PEOPLE)).toThrow(
      new RegExp(`mês do lançamento ${e.id} inválido`),
    );
  });
});

describe("plannedFixedForMonth · recusa mês e data fora do formato", () => {
  it.each(BAD_MONTHS)("recusa o mês pedido %j", (month) => {
    expect(() => plannedFixedForMonth(basePlan(), [], month)).toThrow(RangeError);
  });

  it.each(BAD_DATES)("recusa plan.activeSince %j", (activeSince) => {
    expect(() => plannedFixedForMonth(basePlan({ activeSince }), [], MONTH)).toThrow(
      /início do plano/,
    );
  });

  it.each(BAD_MONTHS)("recusa entry.month %j", (month) => {
    const e = entry({
      part: "fixed",
      amount: 30000,
      month,
      purchaseDate: "2026-11-20",
      installment: { index: 2, count: 10, label: "Sofá" },
    });
    expect(() => plannedFixedForMonth(basePlan(), [e], MONTH)).toThrow(/mês/);
  });

  it.each(BAD_DATES)("recusa entry.purchaseDate %j", (purchaseDate) => {
    const e = entry({
      part: "fixed",
      amount: 30000,
      purchaseDate,
      installment: { index: 2, count: 10, label: "Sofá" },
    });
    expect(() => plannedFixedForMonth(basePlan(), [e], MONTH)).toThrow(/data/);
  });
});

describe("computeFreeNow · recusa mês e data fora do formato", () => {
  it.each(BAD_MONTHS)("recusa o mês pedido %j", (month) => {
    expect(() => computeFreeNow({ plan: basePlan(), entries: [], month })).toThrow(RangeError);
  });

  it.each(BAD_DATES)("recusa plan.activeSince %j", (activeSince) => {
    expect(() =>
      computeFreeNow({ plan: basePlan({ activeSince }), entries: [], month: MONTH }),
    ).toThrow(/início do plano/);
  });

  it("um gasto com entry.month = YYYY-MM-DD não infla mais o livre: dá erro", () => {
    const e = entry({ part: "personal", owner: BETO, payer: BETO, amount: 50000, month: "2026-12-10" });
    expect(() => computeFreeNow({ plan: basePlan(), entries: [e], month: MONTH })).toThrow(
      /mês do lançamento/,
    );
  });
});

describe("settlementTransfers e planShares · entradas inválidas", () => {
  it.each([
    [[ANA, ANA]],
    [[ANA, ""]],
    [[ANA]],
  ])("settlementTransfers recusa casal %j", (people) => {
    expect(() =>
      settlementTransfers({ [ANA]: 100 }, people as unknown as readonly [string, string]),
    ).toThrow(/duas pessoas/);
  });

  it.each([1.5, Number.NaN, Number.POSITIVE_INFINITY, "100"])(
    "planShares recusa partes %j com RangeError em português",
    (parts) => {
      expect(() => planShares(basePlan(), parts as number)).toThrow(/partes precisa ser centavos/);
    },
  );
});
