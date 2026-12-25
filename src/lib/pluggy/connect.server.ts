/**
 * Regras do Open Finance (Pluggy) no servidor, sem depender de rede nem de banco:
 * a Pluggy e a tabela entram por `deps`, para os testes trocarem por versões falsas.
 *
 * - O usuário vem sempre da sessão do Supabase, nunca do navegador.
 * - Antes de gravar um item, o servidor confere na Pluggy que ele foi criado por esse usuário.
 * - O item é guardado no casal do dono; o casal só lê (RLS em public.pluggy_items).
 * - Cada falha sai marcada com a etapa (perfil, cliente_pluggy, token, item, gravacao, exclusao).
 */
import { isPluggyEnabled, resolveIncludeSandbox, type PluggyEnv } from "./config";
import {
  atStep,
  describePluggyFailure,
  PluggyError,
  pluggyFailure,
  type PluggyStep,
} from "./errors";
import type { PluggyErrorCode } from "./messages";
import { syncAccountsAndInvestments } from "./sync.server";
import { syncTransactions } from "./transactions.server";
import type {
  PluggyApi,
  PluggyItemEvent,
  PluggyItemRow,
  PluggyItemStore,
  PluggyItemSummary,
} from "./types";

export type { PluggyErrorCode };
export { PluggyError };

export type PluggyDeps = {
  env: PluggyEnv;
  /**
   * Cria o cliente só quando precisa (e só se as credenciais existem). Com o id de um item do
   * uso pessoal (Meu Pluggy), devolve o cliente com a credencial da pessoa dona dele.
   */
  api: (itemId?: string) => PluggyApi;
  store: PluggyItemStore;
  /** Conexões do uso pessoal e seus donos, como configurado no servidor. Sem segredos. */
  personalItems?: () => { itemId: string; userId: string }[];
  now?: () => Date;
};

/** Intervalo mínimo entre duas leituras pelo botão "Atualizar". */
export const REFRESH_MIN_INTERVAL_MS = 60_000;

// Ids de item da Pluggy são UUID.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const cut = (value: string | null | undefined, max: number) =>
  value ? value.slice(0, max) : null;

/** Roda uma etapa e marca nela qualquer falha (para o log saber onde quebrou). */
async function step<T>(name: PluggyStep, fn: () => T | Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    throw atStep(name, error);
  }
}

/** Chamada à Pluggy: a falha vira upstream ou pluggy_auth, sem detalhes da resposta. */
function callPluggy<T>(name: PluggyStep, fn: () => Promise<T>): Promise<T> {
  return step(name, async () => {
    try {
      return await fn();
    } catch (error) {
      throw pluggyFailure(error);
    }
  });
}

function toRow(item: PluggyItemSummary, coupleId: string, owner: string, now: Date): PluggyItemRow {
  return {
    item_id: item.id,
    couple_id: coupleId,
    connected_by: owner,
    connector_id: typeof item.connector?.id === "number" ? item.connector.id : null,
    connector_name: cut(item.connector?.name, 200),
    status: cut(item.status, 50) || "UNKNOWN",
    execution_status: cut(item.executionStatus, 80),
    error_code: cut(item.error?.code, 80),
    updated_at: now.toISOString(),
  };
}

function personalOwner(itemId: string, deps: PluggyDeps): string | undefined {
  const id = itemId.toLowerCase();
  return deps.personalItems?.().find((p) => p.itemId === id)?.userId;
}

/** Por que uma conexão não foi lida (o botão "Atualizar" mostra em português). */
export type NotUpdatedReason = "login" | "atualizando" | "falha" | "lancamentos";
type DataRead = "ok" | NotUpdatedReason;

/** Status do item na Pluggy que pedem uma ação da pessoa (novo login ou consentimento). */
const NEEDS_LOGIN = new Set(["LOGIN_ERROR", "WAITING_USER_INPUT", "WAITING_USER_ACTION"]);
const STILL_UPDATING = new Set(["CREATED", "UPDATING"]);

function unreadReason(status: string): NotUpdatedReason {
  if (NEEDS_LOGIN.has(status)) return "login";
  if (STILL_UPDATING.has(status)) return "atualizando";
  return "falha";
}

/**
 * Relê o item na Pluggy (fonte da verdade) e grava no casal do dono. Com o item atualizado
 * (status UPDATED), lê também contas, saldos e investimentos. Devolve se os dados foram lidos
 * e, se não, por quê: o app nunca diz "atualizado" sem ter lido.
 *
 * Dono: no uso pessoal, quem a configuração do servidor indica; no widget, o clientUserId
 * que o próprio servidor pôs no token de conexão.
 */
async function syncItem(
  itemId: string,
  deps: PluggyDeps,
  expectedUserId?: string,
): Promise<{ row: PluggyItemRow; read: DataRead }> {
  if (!UUID.test(itemId)) throw new PluggyError("invalid_item", { step: "item" });
  const api = await step("cliente_pluggy", () => deps.api(itemId));
  const item = await callPluggy("item", () => api.fetchItem(itemId));
  if (item.id.toLowerCase() !== itemId.toLowerCase()) {
    throw new PluggyError("invalid_item", { step: "item" });
  }

  const owner = personalOwner(itemId, deps) ?? item.clientUserId;
  if (!owner || (expectedUserId !== undefined && owner !== expectedUserId)) {
    throw new PluggyError("not_owner", { step: "item" });
  }
  const coupleId = await step("perfil", () => deps.store.findCoupleIdForUser(owner));
  if (!coupleId) throw new PluggyError("no_couple", { step: "perfil" });

  const now = deps.now?.() ?? new Date();
  const row = toRow(item, coupleId, owner, now);
  await step("gravacao", () => deps.store.upsertItem(row));

  if (row.status !== "UPDATED") return { row, read: unreadReason(row.status) };
  const ref = { itemId: row.item_id, coupleId, ownerId: owner };
  const accounts = await syncAccountsAndInvestments(ref, api, deps.store, now, callPluggy);
  if (accounts.length === 0) return { row, read: "falha" };
  await step("gravacao", () => deps.store.markDataSynced(row.item_id, now.toISOString()));
  // Depois das contas: uma falha aqui não desfaz os saldos nem a conexão; a próxima
  // atualização tenta de novo. A causa vai para o log, sem dados pessoais, e a tela avisa.
  try {
    await syncTransactions(
      ref,
      accounts,
      api,
      deps.store,
      now,
      callPluggy,
      row.connector_name ?? "Banco",
    );
  } catch (error) {
    console.error(`[pluggy] falha ao ler lançamentos: ${describePluggyFailure(error)}`);
    return { row, read: "lancamentos" };
  }
  return { row, read: "ok" };
}

/** Token de 30 minutos para abrir o widget da Pluggy no navegador. */
export async function createConnectTokenForUser(
  userId: string,
  deps: PluggyDeps,
): Promise<{ accessToken: string; includeSandbox: boolean }> {
  if (!isPluggyEnabled(deps.env)) throw new PluggyError("disabled");
  const coupleId = await step("perfil", () => deps.store.findCoupleIdForUser(userId));
  if (!coupleId) throw new PluggyError("no_couple", { step: "perfil" });

  const api = await step("cliente_pluggy", () => deps.api());
  // pluggy-sdk: createConnectToken(itemId?, options?). O clientUserId vai em options;
  // no primeiro argumento ele seria lido como itemId.
  const { accessToken } = await callPluggy("token", () =>
    api.createConnectToken(undefined, { clientUserId: userId, avoidDuplicates: true }),
  );
  return { accessToken, includeSandbox: resolveIncludeSandbox(deps.env) };
}

/** Chamado pela tela no onSuccess do widget, com o id do item. */
export async function registerItemForUser(
  userId: string,
  itemId: string,
  deps: PluggyDeps,
): Promise<{ connectorName: string | null; status: string }> {
  if (!isPluggyEnabled(deps.env)) throw new PluggyError("disabled");
  const { row } = await syncItem(itemId, deps, userId);
  return { connectorName: row.connector_name, status: row.status };
}

/** Processa um evento do webhook (já autenticado), depois da resposta 200. */
export async function processPluggyEvent(event: PluggyItemEvent, deps: PluggyDeps): Promise<void> {
  if (!isPluggyEnabled(deps.env)) return;
  if (event.event === "item/deleted") {
    await step("exclusao", () => deps.store.deleteItem(event.itemId));
    return;
  }
  await syncItem(event.itemId, deps);
}

/**
 * Botão "Atualizar": relê na Pluggy todas as conexões do casal de quem pediu, cada uma com a
 * sua credencial (inclusive a conexão pessoal do parceiro, já que o casal vê tudo). Uma falha
 * numa conexão não impede as outras; a causa vai para o log, sem dados pessoais.
 *
 * `updated` conta só as conexões lidas de verdade; `notUpdated` diz qual banco ficou de fora e
 * por quê (novo login, ainda atualizando ou falha).
 */
export type RefreshResult = {
  items: number;
  updated: number;
  failed: number;
  skipped: boolean;
  notUpdated: { bank: string; reason: NotUpdatedReason }[];
};

export async function refreshCoupleData(userId: string, deps: PluggyDeps): Promise<RefreshResult> {
  if (!isPluggyEnabled(deps.env)) throw new PluggyError("disabled");
  const coupleId = await step("perfil", () => deps.store.findCoupleIdForUser(userId));
  if (!coupleId) throw new PluggyError("no_couple", { step: "perfil" });

  const known = await step("perfil", () => deps.store.listCoupleItems(coupleId));
  const ids = new Set(known.map((k) => k.item_id));
  for (const p of deps.personalItems?.() ?? []) {
    if (ids.has(p.itemId)) continue;
    const ownerCouple = await step("perfil", () => deps.store.findCoupleIdForUser(p.userId));
    if (ownerCouple === coupleId) ids.add(p.itemId);
  }
  if (ids.size === 0) return { items: 0, updated: 0, failed: 0, skipped: false, notUpdated: [] };

  const now = (deps.now?.() ?? new Date()).getTime();
  const allRecent =
    known.length === ids.size &&
    known.every(
      (k) => k.data_synced_at && now - new Date(k.data_synced_at).getTime() < REFRESH_MIN_INTERVAL_MS,
    );
  if (allRecent) return { items: ids.size, updated: 0, failed: 0, skipped: true, notUpdated: [] };

  const names = new Map(known.map((k) => [k.item_id, k.connector_name]));
  let updated = 0;
  const notUpdated: RefreshResult["notUpdated"] = [];
  for (const itemId of ids) {
    try {
      const { row, read } = await syncItem(itemId, deps);
      if (read === "ok") updated++;
      else notUpdated.push({ bank: row.connector_name || "Banco", reason: read });
    } catch (error) {
      notUpdated.push({ bank: names.get(itemId) || "Banco", reason: "falha" });
      console.error(`[pluggy] falha ao atualizar: ${describePluggyFailure(error)}`);
    }
  }
  return { items: ids.size, updated, failed: notUpdated.length, skipped: false, notUpdated };
}
