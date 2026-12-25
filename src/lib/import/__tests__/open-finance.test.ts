import { describe, expect, it } from "vitest";

import { confirmBlock, isFromBank } from "@/lib/import/open-finance";

const base = { external_id: "pluggy:tx-1", target: "card" as const, card_id: null, pluggy_account_id: "acc-1" };

describe("isFromBank", () => {
  it("reconhece o lançamento vindo da Pluggy pelo id", () => {
    expect(isFromBank(base)).toBe(true);
    expect(isFromBank({ ...base, external_id: "acct:abc:123" })).toBe(false);
  });
});

describe("confirmBlock", () => {
  it("compra de cartão do banco sem cartão do app ligado não confirma", () => {
    expect(confirmBlock(base, "Crédito")).toMatch(/Ligue/);
  });

  it("com cartão ligado, confirma", () => {
    expect(confirmBlock({ ...base, card_id: "app-1" }, "Crédito")).toBeNull();
  });

  it("pagamento da fatura no cartão (Entrada) não precisa do cartão ligado", () => {
    expect(confirmBlock(base, "Entrada")).toBeNull();
  });

  it("extrato importado por arquivo não muda", () => {
    expect(confirmBlock({ ...base, pluggy_account_id: null }, "Crédito")).toBeNull();
  });
});
