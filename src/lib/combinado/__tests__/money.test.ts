import { describe, expect, it } from "vitest";
import { splitByWeights, splitInstallments, toCents } from "@/lib/combinado";
import { ANA, BETO, rng } from "./fixtures";

const INCOME_A = 600000;
const INCOME_B = 400000;

// R22: a parte de quem criou o espaço é arredondada (mais próximo, empate para cima);
// a outra pessoa fica com o restante.
describe("R22 · divisão em centavos", () => {
  it.each([
    { id: "B-R22-1", amount: 10001, creator: ANA, a: 6001, b: 4000 },
    { id: "B-R22-2", amount: 10001, creator: BETO, a: 6001, b: 4000 },
    { id: "B-R22-3", amount: 10002, creator: ANA, a: 6001, b: 4001 },
    { id: "B-R22-4", amount: 1, creator: ANA, a: 1, b: 0 },
    { id: "B-R22-13 (parcela 33334)", amount: 33334, creator: ANA, a: 20000, b: 13334 },
  ])("$id: $amount em 60/40, criador $creator → A $a · B $b", ({ amount, creator, a, b }) => {
    const people = creator === ANA ? ([ANA, BETO] as const) : ([BETO, ANA] as const);
    const weights =
      creator === ANA ? ([INCOME_A, INCOME_B] as const) : ([INCOME_B, INCOME_A] as const);
    expect(splitByWeights(amount, people, weights)).toEqual({ [ANA]: a, [BETO]: b });
  });

  it.each([
    { id: "B-R22-5", creator: ANA, a: 5001, b: 5000 },
    { id: "B-R22-6", creator: BETO, a: 5000, b: 5001 },
  ])("$id: 10001 meio a meio, criador $creator → A $a · B $b", ({ creator, a, b }) => {
    const people = creator === ANA ? ([ANA, BETO] as const) : ([BETO, ANA] as const);
    expect(splitByWeights(10001, people, [1, 1])).toEqual({ [ANA]: a, [BETO]: b });
  });

  it("B-R22-7: usa a proporção exata das rendas (2/3), sem arredondar a porcentagem", () => {
    expect(splitByWeights(10000, [ANA, BETO], [500000, 250000])).toEqual({
      [ANA]: 6667,
      [BETO]: 3333,
    });
  });

  it("não perde precisão com valores e rendas grandes (sem ponto flutuante)", () => {
    // 9.000.000.000.000,01 × 3 / 7 passa de 2^53 se for feito em number.
    const amount = 900_000_000_000_001;
    const split = splitByWeights(amount, [ANA, BETO], [3_000_000_000, 4_000_000_000]);
    expect(split[ANA] + split[BETO]).toBe(amount);
    expect(split[ANA]).toBe(Number((BigInt(amount) * 3n * 2n + 7n) / 14n));
  });

  it("propriedade: a soma das partes é sempre o valor original", () => {
    const r = rng(22);
    for (let i = 0; i < 2000; i++) {
      const amount = r.int(-1_000_000, 10_000_000);
      const weights = [r.int(0, 2_000_000), r.int(1, 2_000_000)] as const;
      const split = splitByWeights(amount, [ANA, BETO], r.next() < 0.5 ? [1, 1] : weights);
      expect(split[ANA] + split[BETO]).toBe(amount);
      expect(Number.isInteger(split[ANA])).toBe(true);
    }
  });

  it("recusa valor que não é centavo inteiro e pesos inválidos", () => {
    expect(() => splitByWeights(10.5, [ANA, BETO], [1, 1])).toThrow(RangeError);
    expect(() => splitByWeights(Number.NaN, [ANA, BETO], [1, 1])).toThrow(RangeError);
    expect(() => splitByWeights(100, [ANA, BETO], [0, 0])).toThrow(RangeError);
    expect(() => splitByWeights(100, [ANA, BETO], [-1, 2])).toThrow(RangeError);
    expect(() => splitByWeights(100, [ANA, ANA], [1, 1])).toThrow(RangeError);
  });
});

describe("R22 · parcelas: as demais arredondam para baixo, a primeira leva o resto", () => {
  it.each([
    { id: "B-R22-9", total: 100000, count: 3, parts: [33334, 33333, 33333] },
    { id: "B-R22-10", total: 10000, count: 6, parts: [1670, 1666, 1666, 1666, 1666, 1666] },
    { id: "B-R22-11", total: 100, count: 3, parts: [34, 33, 33] },
    { id: "B-R22-12", total: 300000, count: 10, parts: Array(10).fill(30000) },
    { id: "à vista", total: 12345, count: 1, parts: [12345] },
    { id: "menos centavos que parcelas", total: 2, count: 3, parts: [2, 0, 0] },
    {
      id: "estorno parcelado (negativo, simétrico)",
      total: -100,
      count: 3,
      parts: [-34, -33, -33],
    },
  ])("$id: $total em $count x", ({ total, count, parts }) => {
    expect(splitInstallments(total, count)).toEqual(parts);
  });

  it("B-R22-12: cada parcela do sofá (30000) em 60/40 → A 18000 · B 12000", () => {
    for (const parcel of splitInstallments(300000, 10)) {
      expect(splitByWeights(parcel, [ANA, BETO], [INCOME_A, INCOME_B])).toEqual({
        [ANA]: 18000,
        [BETO]: 12000,
      });
    }
  });

  it("propriedade: a soma das parcelas é o total", () => {
    const r = rng(9);
    for (let i = 0; i < 1000; i++) {
      const total = r.int(-500000, 5_000_000);
      const count = r.int(1, 48);
      expect(splitInstallments(total, count).reduce((a, b) => a + b, 0)).toBe(total);
    }
  });

  it("recusa número de parcelas inválido", () => {
    expect(() => splitInstallments(100, 0)).toThrow(RangeError);
    expect(() => splitInstallments(100, 1.5)).toThrow(RangeError);
  });
});

describe("toCents · conversão única na borda (reais → centavos)", () => {
  it.each([
    { value: 100.01, cents: 10001 },
    { value: "100.01", cents: 10001 },
    { value: "1234.5", cents: 123450 },
    { value: 0.1 + 0.2, cents: 30 },
    { value: 1.005, cents: 101 },
    { value: -12.345, cents: -1235 },
    { value: "-0.004", cents: 0 },
    { value: 6000, cents: 600000 },
    { value: "  42 ", cents: 4200 },
  ])("$value → $cents", ({ value, cents }) => {
    expect(toCents(value)).toBe(cents);
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY, "", "abc", "1,5", 1e21, "1e3"])(
    "recusa %s",
    (value) => {
      expect(() => toCents(value as number | string)).toThrow(RangeError);
    },
  );
});
