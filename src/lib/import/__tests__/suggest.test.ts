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

  it("entrada no cartão: sempre sugere ignorar, com o motivo certo", () => {
    const pagamento = suggestFor({ description: "PAGTO RECEBIDO", amount: 800, target: "card" });
    expect(pagamento.ignoreReason).toMatch(/fatura/i);
    expect(pagamento.ignoreReason).toMatch(/ignore/i);
    // Dica do banco vale também no cartão, mesmo sem "pagamento" na descrição.
    const pelaDica = suggestFor({ description: "CREDITO", amount: 800, target: "card", hint: "bill_payment" });
    expect(pelaDica.ignoreReason).toMatch(/^Pagamento da fatura/);
    expect(pelaDica.confident).toBe(true);
    const estorno = suggestFor({ description: "Estorno loja", amount: 50, target: "card" });
    expect(estorno.ignoreReason).toMatch(/estorno/i);
    expect(estorno.ignoreReason).toMatch(/ignore/i);
    expect(estorno.ignoreReason).not.toMatch(/confira se quer registrar/i);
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

describe("suggestFor com a dica do banco (Open Finance, regra R10)", () => {
  it("pagamento de fatura na conta: sugere ignorar, mas lembra do cartão que não está no app", () => {
    const s = suggestFor({ description: "PIX ENVIADO", amount: -800, target: "account", hint: "bill_payment" });
    expect(s.ignoreReason).toMatch(/fatura/i);
    expect(s.ignoreReason).toMatch(/gasto único/i);
    expect(s.confident).toBe(true);
  });

  it("transferência entre contas próprias: neutra", () => {
    const s = suggestFor({ description: "TED", amount: -500, target: "account", hint: "own_transfer" });
    expect(s.ignoreReason).toMatch(/contas próprias/i);
  });

  it("investimento: é aporte, não gasto", () => {
    const s = suggestFor({ description: "APLICACAO", amount: -1000, target: "account", hint: "investment" });
    expect(s.ignoreReason).toMatch(/aporte/i);
  });

  it("sem dica, segue as regras de sempre", () => {
    const s = suggestFor({ description: "IFOOD", amount: -30, target: "account", hint: null });
    expect(s.category).toBe("Alimentação");
    expect(s.ignoreReason).toBeUndefined();
  });
});
