import { describe, expect, it, vi } from "vitest";

import {
  classifyHint,
  syncTransactions,
  toImportItem,
  TRANSACTION_DAYS,
} from "@/lib/pluggy/transactions.server";
import type { PluggyAccountSummary, PluggyTransactionSummary } from "@/lib/pluggy/types";

const USER_A = "00000000-0000-0000-0000-00000000000a";
const COUPLE = "11111111-1111-1111-1111-111111111111";
const ITEM = "a5c763cb-0952-457b-9936-630f79c5b016";
const CARD_APP = "33333333-3333-3333-3333-333333333333";
const NOW = new Date("2026-12-28T12:00:00Z");
const ref = { itemId: ITEM, coupleId: COUPLE, ownerId: USER_A };

const bank: PluggyAccountSummary = {
  id: "bank-1",
  itemId: ITEM,
  type: "BANK",
  subtype: "CHECKING_ACCOUNT",
  number: "1234",
  balance: 10,
  name: "Conta",
  marketingName: null,
  currencyCode: "BRL",
  creditData: null,
};
const card: PluggyAccountSummary = { ...bank, id: "card-1", type: "CREDIT", subtype: "CREDIT_CARD" };

function tx(overrides: Partial<PluggyTransactionSummary> = {}): PluggyTransactionSummary {
  return {
    id: "tx-1",
    date: new Date("2026-12-20T00:00:00Z"),
    description: "Padaria do Zé",
    type: "DEBIT",
    amount: -12.5,
    amountInAccountCurrency: null,
    status: "POSTED",
    category: "Bakery",
    operationType: "PIX",
    ...overrides,
  };
}

describe("toImportItem", () => {
  it("conta corrente: saída fica negativa, com id da Pluggy e dono como quem pagou", () => {
    expect(toImportItem(tx(), bank, ref, null)).toEqual({
      couple_id: COUPLE,
      external_id: "pluggy:tx-1",
      date: "2026-12-20",
      description: "Padaria do Zé",
      amount: -12.5,
      target: "account",
      card_id: null,
      responsible_id: USER_A,
      pluggy_account_id: "bank-1",
      hint: null,
    });
  });

  it("conta corrente: entrada fica positiva mesmo se o banco mandar o valor com sinal trocado", () => {
    const row = toImportItem(tx({ type: "CREDIT", amount: -3000, category: "Salary" }), bank, ref, null);
    expect(row?.amount).toBe(3000);
  });

  it("cartão: compra (valor positivo na Pluggy) vira saída no cartão do app ligado", () => {
    const row = toImportItem(
      tx({ amount: 75, type: "DEBIT", category: "Groceries", operationType: null }),
      card,
      ref,
      CARD_APP,
    );
    expect(row).toMatchObject({ amount: -75, target: "card", card_id: CARD_APP });
  });

  it("cartão: compra em outra moeda usa o valor na moeda da conta", () => {
    const row = toImportItem(tx({ amount: 20, amountInAccountCurrency: 110.4 }), card, ref, null);
    expect(row?.amount).toBe(-110.4);
  });

  it("cartão: pagamento da fatura (valor negativo) é entrada no cartão com dica de fatura", () => {
    const row = toImportItem(
      tx({ amount: -800, type: "CREDIT", operationType: "PAGAMENTO_FATURA", category: null }),
      card,
      ref,
      null,
    );
    expect(row).toMatchObject({ amount: 800, target: "card", hint: "bill_payment" });
  });

  it("ignora lançamento ainda pendente no banco (o id muda quando ele compensa)", () => {
    expect(toImportItem(tx({ status: "PENDING" }), bank, ref, null)).toBeNull();
  });

  it("ignora valor zero ou inválido", () => {
    expect(toImportItem(tx({ amount: 0 }), bank, ref, null)).toBeNull();
    expect(toImportItem(tx({ amount: Number.NaN }), bank, ref, null)).toBeNull();
  });
});

describe("classifyHint (regra R10: o que não é gasto)", () => {
  it.each([
    [{ category: "Credit card payment" }, "bill_payment"],
    [{ operationType: "PAGAMENTO_FATURA", category: null }, "bill_payment"],
    [{ category: "Same person transfer - PIX" }, "own_transfer"],
    [{ category: "Fixed income" }, "investment"],
    [{ category: "Investments" }, "investment"],
    [{ operationType: "RESGATE_APLIC_FINANCEIRA", category: null }, "investment"],
    [{ category: "Proceeds interests and dividends" }, null],
    [{ category: "Transfer - PIX" }, null],
    [{ category: null, operationType: null }, null],
  ] as const)("%j vira %j", (overrides, expected) => {
    expect(classifyHint(tx(overrides as Partial<PluggyTransactionSummary>))).toBe(expected);
  });
});

describe("syncTransactions", () => {
  const call = <T>(_: string, fn: () => Promise<T>) => fn();

  function makeApi() {
    return {
      fetchAllTransactions: vi.fn(async (accountId: string) =>
        accountId === "card-1"
          ? [tx({ id: "c1", amount: 50, category: "Groceries" })]
          : [tx({ id: "b1" }), tx({ id: "b2", status: "PENDING" })],
      ),
    };
  }

  it(`busca os últimos ${TRANSACTION_DAYS} dias de cada conta e manda à fila só os compensados`, async () => {
    const api = makeApi();
    const store = {
      linkedCards: vi.fn(async () => ({ "card-1": CARD_APP })),
      addImportItems: vi.fn(async () => 2),
    };
    const added = await syncTransactions(ref, [bank, card], api, store, NOW, call, "Pluggy Bank");
    expect(added).toBe(2);
    expect(api.fetchAllTransactions).toHaveBeenCalledWith("bank-1", {
      dateFrom: "2026-11-13",
      dateTo: "2026-12-28",
    });
    expect(store.linkedCards).toHaveBeenCalledWith(ITEM);
    const [, label, rows] = (store.addImportItems.mock.calls as unknown[][])[0] as [
      unknown,
      string,
      { external_id: string; card_id: string | null }[],
    ];
    expect(label).toBe("Open Finance: Pluggy Bank");
    expect(rows.map((r) => r.external_id)).toEqual(["pluggy:b1", "pluggy:c1"]);
    expect(rows[1].card_id).toBe(CARD_APP);
  });

  it("sem lançamentos novos, não chama a gravação", async () => {
    const api = { fetchAllTransactions: vi.fn(async () => []) };
    const store = { linkedCards: vi.fn(async () => ({})), addImportItems: vi.fn(async () => 0) };
    expect(await syncTransactions(ref, [bank], api, store, NOW, call, "X")).toBe(0);
    expect(store.addImportItems).not.toHaveBeenCalled();
  });

  it("o mesmo id da Pluggy em duas contas entra uma vez só", async () => {
    const api = { fetchAllTransactions: vi.fn(async () => [tx({ id: "dup" })]) };
    const store = { linkedCards: vi.fn(async () => ({})), addImportItems: vi.fn(async () => 1) };
    await syncTransactions(ref, [bank, { ...bank, id: "bank-2" }], api, store, NOW, call, "X");
    const rows = (store.addImportItems.mock.calls as unknown[][])[0][2] as unknown[];
    expect(rows).toHaveLength(1);
  });
});
