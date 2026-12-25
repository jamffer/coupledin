import { describe, expect, it } from "vitest";
import { installmentAmounts } from "../installments";

describe("installmentAmounts (D5: parcelas em centavos inteiros)", () => {
  it("a primeira parcela leva o resto (R22)", () => {
    expect(installmentAmounts(1000, 3)).toEqual([333.34, 333.33, 333.33]);
  });

  it("não deixa sobra de ponto flutuante", () => {
    // A conta antiga gravava 0.15000000000000002 e 0.06999999999999999.
    expect(installmentAmounts(0.29, 2)).toEqual([0.15, 0.14]);
    expect(installmentAmounts(0.15, 9)[0]).toBe(0.07);
    expect(installmentAmounts(0.43, 3)).toEqual([0.15, 0.14, 0.14]);
  });

  it("a soma das parcelas é o total, em centavos", () => {
    for (const [total, count] of [
      [1234.56, 12],
      [19.99, 7],
      [100.1, 3],
    ] as const) {
      const cents = installmentAmounts(total, count).reduce((s, v) => s + Math.round(v * 100), 0);
      expect(cents).toBe(Math.round(total * 100));
    }
  });

  it("recusa quantidade inválida", () => {
    expect(() => installmentAmounts(100, 0)).toThrow(RangeError);
  });
});
