import { describe, expect, it } from "vitest";
import { computePlan, plannedFixedForMonth, splitOverrun } from "@/lib/combinado";
import { ANA, BETO, basePlan, entry } from "./fixtures";

const okPlan = (result: ReturnType<typeof computePlan>) => {
  if (result.status !== "ok") throw new Error(`esperava plano ok, veio ${result.status}`);
  return result;
};

describe("R1 e R4 · contribuições e livre do plano", () => {
  // Ana 6.000, Beto 4.000, partes somando 6.000 (exemplo da R4).
  const r4 = { fixed: 350000, daily: 150000, future: 100000 };

  it.each([
    { model: "proportional", contribution: [360000, 240000], free: [240000, 160000] },
    { model: "equal", contribution: [300000, 300000], free: [300000, 100000] },
    { model: "equal_leftover", contribution: [400000, 200000], free: [200000, 200000] },
  ] as const)(
    "$model → contribuição $contribution, livre $free",
    ({ model, contribution, free }) => {
      const result = okPlan(computePlan(basePlan({ ...r4, model })));
      expect(result.contribution).toEqual({ [ANA]: contribution[0], [BETO]: contribution[1] });
      expect(result.free).toEqual({ [ANA]: free[0], [BETO]: free[1] });
      expect(result.suggestions).toEqual([]);
    },
  );

  it("R1: livre do casal = rendas − Contas fixas − Dia a dia − Futuro", () => {
    const result = okPlan(computePlan(basePlan()));
    expect(result.free[ANA] + result.free[BETO]).toBe(1000000 - 350000 - 150000 - 100000);
    expect(result.coupleFree).toBe(400000);
  });
});

describe("R6 · limites do plano", () => {
  it("B-R6-1: partes 1 centavo acima da renda → não ativa, faltam 1", () => {
    expect(computePlan(basePlan({ future: 500001 }))).toEqual({ status: "short", missing: 1 });
  });

  it("B-R6-2: partes iguais à renda → ativa com livre 0 e 0", () => {
    const result = okPlan(computePlan(basePlan({ future: 500000 })));
    expect(result.free).toEqual({ [ANA]: 0, [BETO]: 0 });
  });

  const lowB = { incomes: { [ANA]: 600000, [BETO]: 250000 } };

  it("B-R6-3: 6.000 e 2.500 meio a meio → não ativa, Beto −500, sugere outra forma", () => {
    const result = computePlan(basePlan({ ...lowB, model: "equal" }));
    expect(result).toMatchObject({
      status: "negative_free",
      person: BETO,
      free: { [ANA]: 300000, [BETO]: -50000 },
      // Estado 2C: "Experimente Proporcional à renda ou Mesma sobra."
      suggestions: ["proportional", "equal_leftover"],
    });
  });

  it("B-R6-4: o mesmo, proporcional → ativa", () => {
    const result = okPlan(computePlan(basePlan({ ...lowB, model: "proportional" })));
    expect(result.contribution).toEqual({ [ANA]: 423529, [BETO]: 176471 });
    expect(result.free).toEqual({ [ANA]: 176471, [BETO]: 73529 });
  });

  it("B-R6-5: o mesmo, mesma sobra → ativa com 1.250 cada", () => {
    const result = okPlan(computePlan(basePlan({ ...lowB, model: "equal_leftover" })));
    expect(result.contribution).toEqual({ [ANA]: 475000, [BETO]: 125000 });
    expect(result.free).toEqual({ [ANA]: 125000, [BETO]: 125000 });
  });

  it("B-R6-6: meio a meio com livre zero para Beto → ativa (zero não é negativo)", () => {
    const result = okPlan(
      computePlan(basePlan({ incomes: { [ANA]: 600000, [BETO]: 300000 }, model: "equal" })),
    );
    expect(result.free).toEqual({ [ANA]: 300000, [BETO]: 0 });
  });

  const zeroB = {
    incomes: { [ANA]: 600000, [BETO]: 0 },
    fixed: 300000,
    daily: 100000,
    future: 100000,
  };

  it("B-R6-7: Beto sem renda, proporcional → ativa e sugere Mesma sobra", () => {
    const result = okPlan(computePlan(basePlan({ ...zeroB, model: "proportional" })));
    expect(result.contribution).toEqual({ [ANA]: 500000, [BETO]: 0 });
    expect(result.free).toEqual({ [ANA]: 100000, [BETO]: 0 });
    expect(result.suggestions).toEqual(["equal_leftover"]);
  });

  it("B-R6-8: Beto sem renda, mesma sobra → contribuição negativa aceita (Beto recebe)", () => {
    const result = okPlan(computePlan(basePlan({ ...zeroB, model: "equal_leftover" })));
    expect(result.contribution).toEqual({ [ANA]: 550000, [BETO]: -50000 });
    expect(result.free).toEqual({ [ANA]: 50000, [BETO]: 50000 });
    expect(result.suggestions).toEqual([]);
  });

  it("B-R6-9: Beto sem renda, meio a meio → não ativa, sugere Mesma sobra primeiro", () => {
    const result = computePlan(basePlan({ ...zeroB, model: "equal" }));
    expect(result).toMatchObject({
      status: "negative_free",
      person: BETO,
      free: { [BETO]: -250000 },
      suggestions: ["equal_leftover", "proportional"],
    });
  });

  it("B-R6-10: nenhuma renda → sem plano, sem dividir por zero", () => {
    const plan = basePlan({ incomes: { [ANA]: 0, [BETO]: 0 }, fixed: 0, daily: 0, future: 0 });
    expect(computePlan(plan)).toEqual({ status: "no_income" });
    expect(computePlan(basePlan({ incomes: { [ANA]: 0, [BETO]: 0 } }))).toEqual({
      status: "no_income",
    });
  });

  it.each([
    ["renda NaN", { incomes: { [ANA]: Number.NaN, [BETO]: 400000 } }],
    ["renda negativa", { incomes: { [ANA]: -1, [BETO]: 400000 } }],
    ["renda faltando", { incomes: { [ANA]: 600000 } }],
    ["parte com centavo quebrado", { daily: 1500.5 }],
    ["parte negativa", { future: -100 }],
    ["a mesma pessoa duas vezes", { people: [ANA, ANA] as [string, string] }],
  ])("recusa entrada inválida: %s", (_label, overrides) => {
    expect(() => computePlan(basePlan(overrides as never))).toThrow(RangeError);
  });
});

describe("R22 · arredondamento no plano", () => {
  it("B-R22-8: rendas 2/3, partes 400001 → contribuições somam 400001", () => {
    const plan = basePlan({
      incomes: { [ANA]: 500000, [BETO]: 250000 },
      fixed: 200001,
      daily: 100000,
      future: 100000,
    });
    const result = okPlan(computePlan(plan));
    expect(result.contribution).toEqual({ [ANA]: 266667, [BETO]: 133334 });
    expect(result.free).toEqual({ [ANA]: 233333, [BETO]: 116666 });
  });

  it("B-R22-15: mesma sobra com partes ímpares, criador Ana", () => {
    const result = okPlan(computePlan(basePlan({ model: "equal_leftover", future: 99999 })));
    expect(result.contribution).toEqual({ [ANA]: 400000, [BETO]: 199999 });
    expect(result.free).toEqual({ [ANA]: 200000, [BETO]: 200001 });
  });

  it("B-R22-16: o mesmo, criador Beto", () => {
    const result = okPlan(
      computePlan(basePlan({ model: "equal_leftover", future: 99999, people: [BETO, ANA] })),
    );
    expect(result.contribution).toEqual({ [ANA]: 399999, [BETO]: 200000 });
    expect(result.free).toEqual({ [ANA]: 200001, [BETO]: 200000 });
  });
});

describe("R5 · divisão do que foge do plano", () => {
  it("proporcional: na proporção das rendas (estouro de 200 → 120/80)", () => {
    expect(splitOverrun(basePlan(), 20000)).toEqual({ [ANA]: 12000, [BETO]: 8000 });
  });

  it("meio a meio e mesma sobra: metade para cada um", () => {
    expect(splitOverrun(basePlan({ model: "equal" }), 20000)).toEqual({
      [ANA]: 10000,
      [BETO]: 10000,
    });
    expect(splitOverrun(basePlan({ model: "equal_leftover" }), 20000)).toEqual({
      [ANA]: 10000,
      [BETO]: 10000,
    });
  });

  it("B-MS-2/3: centavo ímpar fica com quem criou o espaço", () => {
    expect(splitOverrun(basePlan({ model: "equal_leftover" }), 1)).toEqual({ [ANA]: 1, [BETO]: 0 });
    expect(splitOverrun(basePlan({ model: "equal_leftover", people: [BETO, ANA] }), 1)).toEqual({
      [ANA]: 0,
      [BETO]: 1,
    });
  });

  it("proporcional com uma renda zero: tudo para quem tem renda", () => {
    expect(splitOverrun(basePlan({ incomes: { [ANA]: 600000, [BETO]: 0 } }), 10001)).toEqual({
      [ANA]: 10001,
      [BETO]: 0,
    });
  });

  it("sem renda nenhuma não há plano para dividir", () => {
    expect(() => splitOverrun(basePlan({ incomes: { [ANA]: 0, [BETO]: 0 } }), 100)).toThrow(
      RangeError,
    );
  });
});

describe("R14 (decisão 2) · Contas fixas do plano no mês", () => {
  // Sofá conjunto de 3.000 em 10x, comprado depois do aceite do plano (activeSince 2026-11-01).
  const sofa = (index: number, month: string, purchaseDate = "2026-11-20") =>
    entry({
      part: "fixed",
      amount: 30000,
      payer: ANA,
      month,
      purchaseDate,
      installment: { index, count: 10, label: "Sofá" },
    });

  it("mês da 1ª parcela: nada automático (a 1ª parcela é estouro)", () => {
    const result = plannedFixedForMonth(basePlan(), [sofa(1, "2026-12")], "2026-12");
    expect(result).toEqual({ base: 350000, total: 350000, autoInstallments: [] });
  });

  it("mês da 2ª parcela: entra sozinha no plano e aparece listada", () => {
    const result = plannedFixedForMonth(basePlan(), [sofa(2, "2027-01")], "2027-01");
    expect(result.total).toBe(380000);
    expect(result.autoInstallments).toEqual([
      { entryId: expect.any(String), label: "Sofá", index: 2, count: 10, amount: 30000 },
    ]);
  });

  it("parcelado comprado antes do aceite (ou no mesmo dia) não entra automaticamente", () => {
    expect(
      plannedFixedForMonth(basePlan(), [sofa(2, "2027-01", "2026-10-15")], "2027-01").total,
    ).toBe(350000);
    expect(
      plannedFixedForMonth(basePlan(), [sofa(2, "2027-01", "2026-11-01")], "2027-01").total,
    ).toBe(350000);
  });

  it("só conta parcelas do mês pedido e só da parte Contas fixas", () => {
    const daily = entry({
      part: "daily",
      amount: 5000,
      month: "2027-01",
      purchaseDate: "2026-12-01",
      installment: { index: 2, count: 3, label: "Mercado" },
    });
    const result = plannedFixedForMonth(
      basePlan(),
      [sofa(2, "2027-01"), sofa(3, "2027-02"), daily],
      "2027-01",
    );
    expect(result.total).toBe(380000);
    expect(result.autoInstallments).toHaveLength(1);
  });
});
