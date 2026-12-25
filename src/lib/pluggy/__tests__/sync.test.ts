import { describe, expect, it, vi } from "vitest";

import {
  processPluggyEvent,
  refreshCoupleData,
  registerItemForUser,
  type PluggyDeps,
} from "@/lib/pluggy/connect.server";
import { toAccountRow, toInvestmentRow } from "@/lib/pluggy/sync.server";
import type {
  PluggyAccountSummary,
  PluggyInvestmentSummary,
  PluggyItemSummary,
} from "@/lib/pluggy/types";

const USER_A = "00000000-0000-0000-0000-00000000000a";
const USER_B = "00000000-0000-0000-0000-00000000000b";
const USER_C = "00000000-0000-0000-0000-00000000000c";
const COUPLE = "11111111-1111-1111-1111-111111111111";
const COUPLE_C = "22222222-2222-2222-2222-222222222222";
const WIDGET_ITEM = "a5c763cb-0952-457b-9936-630f79c5b016";
const PERSONAL_ITEM_B = "b5c763cb-0952-457b-9936-630f79c5b017";
const NOW = new Date("2026-12-28T12:00:00Z");

const ref = { itemId: WIDGET_ITEM, coupleId: COUPLE, ownerId: USER_A };

function account(overrides: Partial<PluggyAccountSummary> = {}): PluggyAccountSummary {
  return {
    id: "acc-1",
    itemId: WIDGET_ITEM,
    type: "BANK",
    subtype: "CHECKING_ACCOUNT",
    number: "0001/12345-6",
    balance: 1500.257,
    name: "Conta Corrente",
    marketingName: null,
    currencyCode: "BRL",
    creditData: null,
    ...overrides,
  };
}

function investment(overrides: Partial<PluggyInvestmentSummary> = {}): PluggyInvestmentSummary {
  return {
    id: "inv-1",
    itemId: WIDGET_ITEM,
    name: "CDB Banco X 110% CDI",
    code: null,
    type: "FIXED_INCOME",
    subtype: "CDB",
    balance: 5230.1,
    amountOriginal: 5000,
    amountProfit: 230.1,
    currencyCode: "BRL",
    status: "ACTIVE",
    dueDate: new Date("2028-01-03T00:00:00Z"),
    institution: { name: "Banco X" },
    rate: 110,
    rateType: "CDI",
    ...overrides,
  };
}

describe("toAccountRow", () => {
  it("guarda só os 4 últimos dígitos e o saldo em centavos", () => {
    const row = toAccountRow(account(), ref, NOW);
    expect(row).toMatchObject({
      account_id: "acc-1",
      item_id: WIDGET_ITEM,
      couple_id: COUPLE,
      owner_id: USER_A,
      type: "BANK",
      subtype: "CHECKING_ACCOUNT",
      name: "Conta Corrente",
      number_last4: "3456",
      balance: 1500.26,
      currency_code: "BRL",
      credit_limit: null,
      bill_due_date: null,
      updated_at: NOW.toISOString(),
    });
    expect(JSON.stringify(row)).not.toContain("12345");
  });

  it("cartão: limite, disponível e datas da fatura", () => {
    const row = toAccountRow(
      account({
        type: "CREDIT",
        subtype: "CREDIT_CARD",
        number: "5555",
        balance: 820.4,
        marketingName: "Visa Platinum",
        creditData: {
          creditLimit: 5000,
          availableCreditLimit: 4179.6,
          balanceCloseDate: new Date("2027-01-02T00:00:00Z"),
          balanceDueDate: "2027-01-10T00:00:00.000Z",
        },
      }),
      ref,
      NOW,
    );
    expect(row).toMatchObject({
      name: "Visa Platinum",
      number_last4: "5555",
      credit_limit: 5000,
      available_credit_limit: 4179.6,
      bill_close_date: "2027-01-02",
      bill_due_date: "2027-01-10",
    });
  });
});

describe("toInvestmentRow", () => {
  it("guarda nome, tipo, saldo, aplicado, rendimento e dono", () => {
    expect(toInvestmentRow(investment(), ref, NOW)).toMatchObject({
      investment_id: "inv-1",
      couple_id: COUPLE,
      owner_id: USER_A,
      name: "CDB Banco X 110% CDI",
      type: "FIXED_INCOME",
      subtype: "CDB",
      balance: 5230.1,
      amount_original: 5000,
      amount_profit: 230.1,
      status: "ACTIVE",
      due_date: "2028-01-03",
      institution: "Banco X",
      rate: 110,
      rate_type: "CDI",
    });
  });
});

function item(overrides: Partial<PluggyItemSummary> = {}): PluggyItemSummary {
  return {
    id: WIDGET_ITEM,
    clientUserId: USER_A,
    status: "UPDATED",
    executionStatus: "SUCCESS",
    error: null,
    connector: { id: 2, name: "Pluggy Bank" },
    ...overrides,
  };
}

function makeDeps(options: { synced?: string | null } = {}) {
  const widgetApi = {
    createConnectToken: vi.fn(async () => ({ accessToken: "t" })),
    fetchItem: vi.fn(async (id: string) => item({ id })),
    fetchAccounts: vi.fn(async () => ({ results: [account()] })),
    fetchInvestments: vi.fn(async () => ({ results: [investment()], totalPages: 1 })),
    fetchAllTransactions: vi.fn(async () => [
      {
        id: "tx-1",
        date: "2026-12-20T00:00:00.000Z",
        description: "Padaria",
        type: "DEBIT",
        amount: -12.5,
        status: "POSTED",
      },
    ]),
  };
  const personalApi = {
    ...widgetApi,
    // O acesso pessoal não usa clientUserId.
    fetchItem: vi.fn(async (id: string) => item({ id, clientUserId: null })),
    fetchAccounts: vi.fn(async () => ({ results: [account({ id: "acc-b", itemId: PERSONAL_ITEM_B })] })),
    fetchInvestments: vi.fn(async () => ({ results: [], totalPages: 1 })),
  };
  const couples: Record<string, string> = { [USER_A]: COUPLE, [USER_B]: COUPLE, [USER_C]: COUPLE_C };
  const store = {
    findCoupleIdForUser: vi.fn(async (userId: string) => couples[userId] ?? null),
    upsertItem: vi.fn(async () => {}),
    deleteItem: vi.fn(async () => {}),
    listCoupleItems: vi.fn(async () => [
      { item_id: WIDGET_ITEM, data_synced_at: options.synced ?? null, connector_name: "Pluggy Bank" },
    ]),
    replaceAccounts: vi.fn(async () => {}),
    replaceInvestments: vi.fn(async () => {}),
    markDataSynced: vi.fn(async () => {}),
    linkedCards: vi.fn(async () => ({})),
    addImportItems: vi.fn(async () => 1),
  };
  const api = vi.fn((itemId?: string) => (itemId === PERSONAL_ITEM_B ? personalApi : widgetApi));
  const deps: PluggyDeps = {
    env: { PLUGGY_ENABLED: "true" },
    api,
    store,
    personalItems: () => [{ itemId: PERSONAL_ITEM_B, userId: USER_B }],
    now: () => NOW,
  };
  return { deps, store, widgetApi, personalApi, api };
}

describe("registerItemForUser lê contas e investimentos", () => {
  it("grava o item, as contas, os investimentos e a hora da leitura", async () => {
    const { deps, store } = makeDeps();
    await registerItemForUser(USER_A, WIDGET_ITEM, deps);
    expect(store.replaceAccounts).toHaveBeenCalledWith(
      ref,
      [expect.objectContaining({ account_id: "acc-1", couple_id: COUPLE })],
    );
    expect(store.replaceInvestments).toHaveBeenCalledWith(
      ref,
      [expect.objectContaining({ investment_id: "inv-1" })],
    );
    expect(store.markDataSynced).toHaveBeenCalledWith(WIDGET_ITEM, NOW.toISOString());
  });

  it("manda os lançamentos para a fila Revisar, no nome de quem é dono da conexão", async () => {
    const { deps, store } = makeDeps();
    await registerItemForUser(USER_A, WIDGET_ITEM, deps);
    expect(store.addImportItems).toHaveBeenCalledWith(ref, "Open Finance: Pluggy Bank", [
      expect.objectContaining({ external_id: "pluggy:tx-1", amount: -12.5, responsible_id: USER_A }),
    ]);
  });

  it("falha ao ler lançamentos não desfaz contas e saldos nem a conexão", async () => {
    const { deps, store, widgetApi } = makeDeps();
    widgetApi.fetchAllTransactions.mockRejectedValueOnce({ code: 500 });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(registerItemForUser(USER_A, WIDGET_ITEM, deps)).resolves.toBeDefined();
    expect(store.replaceAccounts).toHaveBeenCalled();
    expect(store.markDataSynced).toHaveBeenCalled();
    expect(log.mock.calls[0][0]).toContain("etapa=lancamentos");
    expect(log.mock.calls[0][0]).not.toContain("Padaria");
    log.mockRestore();
  });

  it("Atualizar com falha nos lançamentos não conta como atualizado e diz qual banco", async () => {
    const { deps, widgetApi } = makeDeps();
    deps.personalItems = () => [];
    widgetApi.fetchAllTransactions.mockRejectedValueOnce({ code: 500 });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await refreshCoupleData(USER_A, deps);
    expect(result).toMatchObject({ updated: 0, failed: 1 });
    expect(result.notUpdated).toEqual([{ bank: "Pluggy Bank", reason: "lancamentos" }]);
    log.mockRestore();
  });

  it("não lê dados de um item que ainda não terminou de atualizar", async () => {
    const { deps, store, widgetApi } = makeDeps();
    widgetApi.fetchItem.mockResolvedValueOnce(item({ status: "UPDATING" }));
    await registerItemForUser(USER_A, WIDGET_ITEM, deps);
    expect(store.upsertItem).toHaveBeenCalled();
    expect(widgetApi.fetchAccounts).not.toHaveBeenCalled();
    expect(store.replaceAccounts).not.toHaveBeenCalled();
  });

  it("lista vazia (autorização vencida) não apaga as contas já guardadas", async () => {
    const { deps, store, widgetApi } = makeDeps();
    widgetApi.fetchAccounts.mockResolvedValueOnce({ results: [] });
    await registerItemForUser(USER_A, WIDGET_ITEM, deps);
    expect(store.replaceAccounts).not.toHaveBeenCalled();
    expect(store.markDataSynced).not.toHaveBeenCalled();
  });

  it("junta todas as páginas de investimentos", async () => {
    const { deps, store, widgetApi } = makeDeps();
    widgetApi.fetchInvestments
      .mockResolvedValueOnce({ results: [investment({ id: "inv-1" })], totalPages: 2 })
      .mockResolvedValueOnce({ results: [investment({ id: "inv-2" })], totalPages: 2 });
    await registerItemForUser(USER_A, WIDGET_ITEM, deps);
    expect(widgetApi.fetchInvestments).toHaveBeenNthCalledWith(2, WIDGET_ITEM, undefined, {
      page: 2,
      pageSize: 500,
    });
    const rows = (store.replaceInvestments.mock.calls as unknown[][])[0][1] as { investment_id: string }[];
    expect(rows.map((r) => r.investment_id)).toEqual(["inv-1", "inv-2"]);
  });
});

describe("refreshCoupleData (botão Atualizar)", () => {
  it("relê as conexões do casal, inclusive a conexão pessoal do parceiro, cada uma com a sua credencial", async () => {
    const { deps, store, api, personalApi } = makeDeps();
    const result = await refreshCoupleData(USER_A, deps);
    expect(result).toEqual({ items: 2, updated: 2, failed: 0, skipped: false, notUpdated: [] });
    expect(api).toHaveBeenCalledWith(PERSONAL_ITEM_B);
    expect(personalApi.fetchItem).toHaveBeenCalledWith(PERSONAL_ITEM_B);
    // O dono da conexão pessoal vem da configuração do servidor, não da Pluggy.
    expect(store.upsertItem).toHaveBeenCalledWith(
      expect.objectContaining({ item_id: PERSONAL_ITEM_B, couple_id: COUPLE, connected_by: USER_B }),
    );
    expect(store.replaceAccounts).toHaveBeenCalledWith(
      { itemId: PERSONAL_ITEM_B, coupleId: COUPLE, ownerId: USER_B },
      [expect.objectContaining({ account_id: "acc-b" })],
    );
  });

  it("outro casal não lê a conexão pessoal de B", async () => {
    const { deps, personalApi, store } = makeDeps();
    store.listCoupleItems.mockResolvedValueOnce([]);
    const result = await refreshCoupleData(USER_C, deps);
    expect(result.items).toBe(0);
    expect(personalApi.fetchItem).not.toHaveBeenCalled();
  });

  it("evita chamadas repetidas: lido há menos de 1 minuto, não chama a Pluggy", async () => {
    const { deps, widgetApi } = makeDeps({ synced: new Date(NOW.getTime() - 30_000).toISOString() });
    deps.personalItems = () => [];
    const result = await refreshCoupleData(USER_A, deps);
    expect(result).toMatchObject({ skipped: true, updated: 0 });
    expect(widgetApi.fetchItem).not.toHaveBeenCalled();
  });

  it("uma conexão com falha não impede as outras", async () => {
    const { deps, widgetApi } = makeDeps();
    widgetApi.fetchItem.mockRejectedValueOnce({ code: 500 });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await refreshCoupleData(USER_A, deps);
    expect(result).toEqual({
      items: 2,
      updated: 1,
      failed: 1,
      skipped: false,
      notUpdated: [{ bank: "Pluggy Bank", reason: "falha" }],
    });
    expect(log.mock.calls[0][0]).toContain("etapa=item");
    log.mockRestore();
  });

  it("conexão com erro de login não conta como atualizada e diz qual banco", async () => {
    const { deps, store, widgetApi } = makeDeps();
    widgetApi.fetchItem.mockResolvedValueOnce(
      item({ status: "LOGIN_ERROR", connector: { id: 2, name: "Banco X" } }),
    );
    const result = await refreshCoupleData(USER_A, deps);
    expect(result).toMatchObject({ updated: 1, failed: 1 });
    expect(result.notUpdated).toEqual([{ bank: "Banco X", reason: "login" }]);
    expect(store.replaceAccounts).toHaveBeenCalledTimes(1);
  });

  it("conexão ainda atualizando no banco não conta como atualizada", async () => {
    const { deps, widgetApi } = makeDeps();
    widgetApi.fetchItem.mockResolvedValueOnce(item({ status: "UPDATING" }));
    const result = await refreshCoupleData(USER_A, deps);
    expect(result.notUpdated).toEqual([{ bank: "Pluggy Bank", reason: "atualizando" }]);
  });

  it("banco que não devolve contas não conta como atualizado", async () => {
    const { deps, widgetApi } = makeDeps();
    widgetApi.fetchAccounts.mockResolvedValueOnce({ results: [] });
    const result = await refreshCoupleData(USER_A, deps);
    expect(result).toMatchObject({ updated: 1, failed: 1 });
    expect(result.notUpdated).toEqual([{ bank: "Pluggy Bank", reason: "falha" }]);
  });

  it("com a chave desligada, não chama a Pluggy", async () => {
    const { deps, api } = makeDeps();
    deps.env = {};
    await expect(refreshCoupleData(USER_A, deps)).rejects.toMatchObject({ code: "disabled" });
    expect(api).not.toHaveBeenCalled();
  });
});

describe("webhook", () => {
  it("item/updated relê os dados do item com a credencial certa", async () => {
    const { deps, store, personalApi } = makeDeps();
    await processPluggyEvent({ event: "item/updated", itemId: PERSONAL_ITEM_B }, deps);
    expect(personalApi.fetchAccounts).toHaveBeenCalledWith(PERSONAL_ITEM_B);
    expect(store.markDataSynced).toHaveBeenCalledWith(PERSONAL_ITEM_B, NOW.toISOString());
  });

  it("transactions/created lê os lançamentos novos para a fila", async () => {
    const { deps, store } = makeDeps();
    await processPluggyEvent({ event: "transactions/created", itemId: WIDGET_ITEM }, deps);
    expect(store.addImportItems).toHaveBeenCalled();
  });
});
