import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  createConnectTokenForUser,
  PluggyError,
  processPluggyEvent,
  registerItemForUser,
  type PluggyDeps,
} from "@/lib/pluggy/connect.server";
import type { PluggyItemSummary } from "@/lib/pluggy/types";

const USER = "00000000-0000-0000-0000-00000000000a";
const OTHER_USER = "00000000-0000-0000-0000-00000000000c";
const COUPLE = "11111111-1111-1111-1111-111111111111";
const ITEM_ID = "a5c763cb-0952-457b-9936-630f79c5b016";
const NOW = new Date("2026-12-28T12:00:00Z");

function item(overrides: Partial<PluggyItemSummary> = {}): PluggyItemSummary {
  return {
    id: ITEM_ID,
    clientUserId: USER,
    status: "UPDATED",
    executionStatus: "SUCCESS",
    error: null,
    connector: { id: 2, name: "Pluggy Bank" },
    ...overrides,
  };
}

function makeDeps(env: Record<string, string | undefined> = { PLUGGY_ENABLED: "true" }) {
  const api = {
    createConnectToken: vi.fn(async () => ({ accessToken: "connect-token" })),
    fetchItem: vi.fn(async () => item()),
    fetchAccounts: vi.fn(async () => ({ results: [] })),
    fetchInvestments: vi.fn(async () => ({ results: [] })),
    fetchAllTransactions: vi.fn(async () => []),
  };
  const store = {
    findCoupleIdForUser: vi.fn(async (userId: string) => (userId === USER ? COUPLE : null)),
    upsertItem: vi.fn(async () => {}),
    deleteItem: vi.fn(async () => {}),
    listCoupleItems: vi.fn(async () => []),
    replaceAccounts: vi.fn(async () => {}),
    replaceInvestments: vi.fn(async () => {}),
    markDataSynced: vi.fn(async () => {}),
    linkedCards: vi.fn(async () => ({})),
    addImportItems: vi.fn(async () => 0),
  };
  const deps: PluggyDeps = { env, api: () => api, store, now: () => NOW };
  return { deps, api, store };
}

describe("createConnectTokenForUser", () => {
  it("com a chave desligada, não chama a Pluggy", async () => {
    const { deps, api } = makeDeps({});
    await expect(createConnectTokenForUser(USER, deps)).rejects.toMatchObject({
      code: "disabled",
    });
    expect(api.createConnectToken).not.toHaveBeenCalled();
  });

  it("usa o usuário da sessão como options.clientUserId (não no primeiro argumento)", async () => {
    const { deps, api } = makeDeps({ PLUGGY_ENABLED: "true", VERCEL_ENV: "production" });
    const result = await createConnectTokenForUser(USER, deps);
    expect(api.createConnectToken).toHaveBeenCalledWith(undefined, {
      clientUserId: USER,
      avoidDuplicates: true,
    });
    expect(result).toEqual({ accessToken: "connect-token", includeSandbox: false });
  });

  it("liga o banco de teste fora da produção", async () => {
    const { deps } = makeDeps({ PLUGGY_ENABLED: "true", VERCEL_ENV: "preview" });
    await expect(createConnectTokenForUser(USER, deps)).resolves.toMatchObject({
      includeSandbox: true,
    });
  });

  it("quem ainda não tem casal não conecta banco", async () => {
    const { deps, api } = makeDeps();
    await expect(createConnectTokenForUser(OTHER_USER, deps)).rejects.toMatchObject({
      code: "no_couple",
    });
    expect(api.createConnectToken).not.toHaveBeenCalled();
  });

  it("uma falha da Pluggy vira mensagem genérica, sem detalhes internos", async () => {
    const { deps, api } = makeDeps();
    api.createConnectToken.mockRejectedValueOnce(new Error("401 client secret inválido xyz"));
    const error = await createConnectTokenForUser(USER, deps).catch((e) => e);
    expect(error).toBeInstanceOf(PluggyError);
    expect(error.code).toBe("upstream");
    expect(error.message).not.toContain("xyz");
    expect(error.diagnosis.step).toBe("token");
  });

  it("Pluggy recusando as credenciais (401) vira pluggy_auth na etapa token", async () => {
    const { deps, api } = makeDeps();
    api.createConnectToken.mockRejectedValueOnce({ code: 401, message: "Unauthorized" });
    await expect(createConnectTokenForUser(USER, deps)).rejects.toMatchObject({
      code: "pluggy_auth",
      diagnosis: { step: "token", status: 401 },
    });
  });

  it("falha do banco ao ler o perfil fica marcada na etapa perfil", async () => {
    const { deps, store, api } = makeDeps();
    store.findCoupleIdForUser.mockRejectedValueOnce(
      new PluggyError("db_key_invalid", { status: 401 }),
    );
    await expect(createConnectTokenForUser(USER, deps)).rejects.toMatchObject({
      code: "db_key_invalid",
      diagnosis: { step: "perfil", status: 401 },
    });
    expect(api.createConnectToken).not.toHaveBeenCalled();
  });

  it("erro qualquer ao ler o perfil vira unexpected com a etapa e o tipo do erro", async () => {
    const { deps, store } = makeDeps();
    store.findCoupleIdForUser.mockRejectedValueOnce(new TypeError("fetch failed segredo"));
    const error = await createConnectTokenForUser(USER, deps).catch((e) => e);
    expect(error).toMatchObject({
      code: "unexpected",
      diagnosis: { step: "perfil", errorName: "TypeError" },
    });
    expect(error.message).not.toContain("segredo");
  });

  it("credencial da Pluggy ausente fica marcada na etapa cliente_pluggy", async () => {
    const { deps } = makeDeps();
    deps.api = () => {
      throw new PluggyError("not_configured", { variable: "PLUGGY_CLIENT_SECRET" });
    };
    await expect(createConnectTokenForUser(USER, deps)).rejects.toMatchObject({
      code: "not_configured",
      diagnosis: { step: "cliente_pluggy", variable: "PLUGGY_CLIENT_SECRET" },
    });
  });
});

describe("registerItemForUser", () => {
  beforeEach(() => vi.clearAllMocks());

  it("confere na Pluggy e grava o item no casal de quem conectou", async () => {
    const { deps, api, store } = makeDeps();
    const result = await registerItemForUser(USER, ITEM_ID, deps);
    expect(api.fetchItem).toHaveBeenCalledWith(ITEM_ID);
    expect(store.upsertItem).toHaveBeenCalledWith({
      item_id: ITEM_ID,
      couple_id: COUPLE,
      connected_by: USER,
      connector_id: 2,
      connector_name: "Pluggy Bank",
      status: "UPDATED",
      execution_status: "SUCCESS",
      error_code: null,
      updated_at: NOW.toISOString(),
    });
    expect(result).toEqual({ connectorName: "Pluggy Bank", status: "UPDATED" });
  });

  it("recusa item de outra pessoa (id enviado pelo navegador não basta)", async () => {
    const { deps, api, store } = makeDeps();
    api.fetchItem.mockResolvedValueOnce(item({ clientUserId: OTHER_USER }));
    await expect(registerItemForUser(USER, ITEM_ID, deps)).rejects.toMatchObject({
      code: "not_owner",
    });
    expect(store.upsertItem).not.toHaveBeenCalled();
  });

  it("recusa item sem dono", async () => {
    const { deps, api, store } = makeDeps();
    api.fetchItem.mockResolvedValueOnce(item({ clientUserId: null }));
    await expect(registerItemForUser(USER, ITEM_ID, deps)).rejects.toMatchObject({
      code: "not_owner",
    });
    expect(store.upsertItem).not.toHaveBeenCalled();
  });

  it("recusa id que não é de item", async () => {
    const { deps, api } = makeDeps();
    await expect(registerItemForUser(USER, "../connectors", deps)).rejects.toMatchObject({
      code: "invalid_item",
    });
    expect(api.fetchItem).not.toHaveBeenCalled();
  });

  it("com a chave desligada, não grava", async () => {
    const { deps, api } = makeDeps({});
    await expect(registerItemForUser(USER, ITEM_ID, deps)).rejects.toMatchObject({
      code: "disabled",
    });
    expect(api.fetchItem).not.toHaveBeenCalled();
  });

  it("falha ao gravar fica marcada na etapa gravacao", async () => {
    const { deps, store } = makeDeps();
    store.upsertItem.mockRejectedValueOnce(new PluggyError("db_error", { code: "23503", status: 409 }));
    await expect(registerItemForUser(USER, ITEM_ID, deps)).rejects.toMatchObject({
      code: "db_error",
      diagnosis: { step: "gravacao", code: "23503", status: 409 },
    });
  });

  it("falha ao ler o item na Pluggy fica marcada na etapa item", async () => {
    const { deps, api } = makeDeps();
    api.fetchItem.mockRejectedValueOnce({ code: 404, message: "not found" });
    await expect(registerItemForUser(USER, ITEM_ID, deps)).rejects.toMatchObject({
      code: "upstream",
      diagnosis: { step: "item", status: 404 },
    });
  });

  it("guarda o código de erro do item", async () => {
    const { deps, api, store } = makeDeps();
    api.fetchItem.mockResolvedValueOnce(
      item({ status: "LOGIN_ERROR", executionStatus: "INVALID_CREDENTIALS", error: { code: "INVALID_CREDENTIALS" } }),
    );
    await registerItemForUser(USER, ITEM_ID, deps);
    expect(store.upsertItem).toHaveBeenCalledWith(
      expect.objectContaining({ status: "LOGIN_ERROR", error_code: "INVALID_CREDENTIALS" }),
    );
  });
});

describe("processPluggyEvent", () => {
  it("item/updated relê o item na Pluggy e atualiza o casal do dono", async () => {
    const { deps, api, store } = makeDeps();
    await processPluggyEvent({ event: "item/updated", itemId: ITEM_ID }, deps);
    expect(api.fetchItem).toHaveBeenCalledWith(ITEM_ID);
    expect(store.upsertItem).toHaveBeenCalledWith(
      expect.objectContaining({ item_id: ITEM_ID, couple_id: COUPLE }),
    );
  });

  it("item/created grava mesmo sem o onSuccess da tela (conexão em segundo plano)", async () => {
    const { deps, store } = makeDeps();
    await processPluggyEvent({ event: "item/created", itemId: ITEM_ID }, deps);
    expect(store.upsertItem).toHaveBeenCalledTimes(1);
  });

  it("item/error atualiza a situação", async () => {
    const { deps, api, store } = makeDeps();
    api.fetchItem.mockResolvedValueOnce(item({ status: "OUTDATED", error: { code: "SITE_NOT_AVAILABLE" } }));
    await processPluggyEvent({ event: "item/error", itemId: ITEM_ID }, deps);
    expect(store.upsertItem).toHaveBeenCalledWith(
      expect.objectContaining({ status: "OUTDATED", error_code: "SITE_NOT_AVAILABLE" }),
    );
  });

  it("item/deleted apaga a conexão sem consultar a Pluggy", async () => {
    const { deps, api, store } = makeDeps();
    await processPluggyEvent({ event: "item/deleted", itemId: ITEM_ID }, deps);
    expect(store.deleteItem).toHaveBeenCalledWith(ITEM_ID);
    expect(api.fetchItem).not.toHaveBeenCalled();
  });

  it("item de usuário sem casal não é gravado", async () => {
    const { deps, api, store } = makeDeps();
    api.fetchItem.mockResolvedValueOnce(item({ clientUserId: OTHER_USER }));
    await expect(processPluggyEvent({ event: "item/updated", itemId: ITEM_ID }, deps)).rejects.toMatchObject({
      code: "no_couple",
    });
    expect(store.upsertItem).not.toHaveBeenCalled();
  });

  it("com a chave desligada, ignora o evento", async () => {
    const { deps, api, store } = makeDeps({});
    await processPluggyEvent({ event: "item/updated", itemId: ITEM_ID }, deps);
    expect(api.fetchItem).not.toHaveBeenCalled();
    expect(store.upsertItem).not.toHaveBeenCalled();
  });
});
