import { describe, expect, it } from "vitest";

import { confirmBlock, isFromBank } from "@/lib/import/open-finance";

const base = {
  external_id: "pluggy:tx-1",
  target: "card" as const,
  card_id: null,
  pluggy_account_id: "acc-1",
  amount: -100,
};

describe("isFromBank", () => {
  it("reconhece o lançamento vindo da Pluggy pelo id", () => {
    expect(isFromBank(base)).toBe(true);
    expect(isFromBank({ ...base, external_id: "acct:abc:123" })).toBe(false);
  });
});

describe("confirmBlock", () => {
  it("compra de cartão do banco sem cartão do app ligado não confirma e aponta Cartões", () => {
    expect(confirmBlock(base, "Crédito")).toEqual({
      text: expect.stringMatching(/Ligue/),
      linkCards: true,
    });
  });

  it("com cartão ligado, confirma", () => {
    expect(confirmBlock({ ...base, card_id: "app-1" }, "Crédito")).toBeNull();
  });

  it("extrato importado por arquivo: compra no cartão não muda", () => {
    expect(confirmBlock({ ...base, pluggy_account_id: null }, "Crédito")).toBeNull();
  });

  it("entrada no cartão (pagamento da fatura ou estorno) nunca confirma, em nenhum tipo", () => {
    const pagamento = { ...base, card_id: "app-1", amount: 800 };
    for (const type of ["Crédito", "Débito", "Entrada"]) {
      expect(confirmBlock(pagamento, type)).toEqual({
        text: expect.stringMatching(/ignore/i),
        linkCards: false,
      });
    }
  });

  it("entrada no cartão vinda de extrato em arquivo também não confirma", () => {
    expect(
      confirmBlock({ ...base, external_id: "arquivo:1", pluggy_account_id: null, amount: 50 }, "Crédito"),
    ).not.toBeNull();
  });

  it("entrada na conta continua confirmando", () => {
    expect(confirmBlock({ ...base, target: "account", amount: 500 }, "Entrada")).toBeNull();
  });
});
