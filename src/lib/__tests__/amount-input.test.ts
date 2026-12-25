import { describe, expect, it } from "vitest";

import { formatAmountInput, parseAmountInput, sanitizeAmountText } from "@/lib/amount-input";

describe("parseAmountInput (campo de valor com teclado decimal do celular)", () => {
  it("aceita vírgula como separador decimal", () => {
    expect(parseAmountInput("12,50")).toBe(12.5);
    expect(parseAmountInput("12,5")).toBe(12.5);
    expect(parseAmountInput("0,99")).toBe(0.99);
  });

  it("aceita ponto de milhar com vírgula decimal", () => {
    expect(parseAmountInput("1.234,56")).toBe(1234.56);
    expect(parseAmountInput("1.500")).toBe(1500);
  });

  it("aceita ponto decimal (teclado em inglês)", () => {
    expect(parseAmountInput("12.5")).toBe(12.5);
    expect(parseAmountInput("12.50")).toBe(12.5);
  });

  it("inteiros e vírgula no fim, durante a digitação", () => {
    expect(parseAmountInput("1500")).toBe(1500);
    expect(parseAmountInput("12,")).toBe(12);
  });

  it("vazio ou sem número vira 0 (o formulário pede um valor maior que zero)", () => {
    expect(parseAmountInput("")).toBe(0);
    expect(parseAmountInput("abc")).toBe(0);
    expect(parseAmountInput(",")).toBe(0);
  });

  it("ignora R$ e espaços colados", () => {
    expect(parseAmountInput("R$ 45,90")).toBe(45.9);
  });

  it("formato em inglês colado: ponto depois da vírgula é decimal, vírgula é milhar", () => {
    expect(parseAmountInput("1,234.56")).toBe(1234.56);
    expect(parseAmountInput("1,234,567.8")).toBe(1234567.8);
    expect(parseAmountInput("$1,234.56")).toBe(1234.56);
  });

  it("formato brasileiro continua igual com vírgula depois do ponto", () => {
    expect(parseAmountInput("1.234.567,89")).toBe(1234567.89);
  });
});

describe("sanitizeAmountText (texto do campo durante a digitação)", () => {
  it("remove o sinal de menos", () => {
    expect(sanitizeAmountText("-12,50")).toBe("12,50");
    expect(sanitizeAmountText("1-2")).toBe("12");
  });

  it("mantém o resto do que foi digitado", () => {
    expect(sanitizeAmountText("R$ 1.234,56")).toBe("R$ 1.234,56");
    expect(sanitizeAmountText("")).toBe("");
  });
});

describe("formatAmountInput (valor salvo de volta no campo, na edição)", () => {
  it("mostra com vírgula e sem zeros à toa", () => {
    expect(formatAmountInput(12.5)).toBe("12,50");
    expect(formatAmountInput(300)).toBe("300");
    expect(formatAmountInput(0)).toBe("");
  });

  it("ida e volta mantém o valor", () => {
    for (const n of [0.01, 12.5, 300, 1234.56]) {
      expect(parseAmountInput(formatAmountInput(n))).toBe(n);
    }
  });
});
