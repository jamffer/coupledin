import { describe, it, expect } from "vitest";
import { suggestFor } from "@/lib/import/suggest";

describe("suggestFor", () => {
  it.each([
    ["IFOOD *RESTAURANTE", "Alimentação"],
    ["Uber *Trip", "Transporte"],
    ["POSTO SHELL", "Transporte"],
    ["DROGASIL 123", "Saúde"],
    ["NETFLIX.COM", "Lazer"],
    ["ENEL CONTA LUZ", "Moradia"],
    ["SUPERMERCADO EXTRA", "Alimentação"],
    ["MERCADOLIVRE*3ITENS", "Outros"],
  ])("%s -> %s", (description, category) => {
    expect(suggestFor({ description, amount: -10, target: "account" }).category).toBe(category);
  });

  it("treats money coming in on an account as income", () => {
    const s = suggestFor({ description: "SALARIO", amount: 5000, target: "account" });
    expect(s.type).toBe("Entrada");
    expect(s.category).toBe("Salário");
    expect(s.division).toBe("Individual");
  });

  it("uses a generic income category with low confidence for unknown inflows", () => {
    const s = suggestFor({ description: "PIX RECEBIDO MARIA", amount: 80, target: "account" });
    expect(s.category).toBe("Outros ganhos");
    expect(s.confident).toBe(false);
  });

  it("uses Crédito for card purchases and Débito for account outflows", () => {
    expect(suggestFor({ description: "X", amount: -1, target: "card" }).type).toBe("Crédito");
    expect(suggestFor({ description: "X", amount: -1, target: "account" }).type).toBe("Débito");
  });

  it("suggests ignoring card bill payments (already counted as card purchases)", () => {
    expect(
      suggestFor({ description: "Pagamento de fatura Nubank", amount: -1500, target: "account" }).ignoreReason,
    ).toMatch(/fatura/i);
    expect(
      suggestFor({ description: "Pagamento recebido", amount: 1500, target: "card" }).ignoreReason,
    ).toMatch(/fatura/i);
  });

  it("flags transfers between the couple's own accounts", () => {
    expect(
      suggestFor({ description: "Aplicação RDB", amount: -100, target: "account" }).ignoreReason,
    ).toBeTruthy();
  });

  it("defaults expenses to a joint 50/50 split", () => {
    expect(suggestFor({ description: "X", amount: -1, target: "account" }).division).toBe("Conjunta 50/50");
  });

  it("marks ambiguous descriptions as low confidence", () => {
    expect(suggestFor({ description: "PIX JOAO SILVA", amount: -50, target: "account" }).confident).toBe(false);
    expect(suggestFor({ description: "IFOOD", amount: -50, target: "account" }).confident).toBe(true);
  });
});
