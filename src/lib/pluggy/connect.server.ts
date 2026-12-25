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
import { atStep, PluggyError, pluggyFailure, type PluggyStep } from "./errors";
import type { PluggyErrorCode } from "./messages";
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
  /** Cria o cliente só quando precisa (e só se as credenciais existem). */
  api: () => PluggyApi;
  store: PluggyItemStore;
  now?: () => Date;
};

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

/** Relê o item na Pluggy (fonte da verdade) e grava no casal do dono. */
async function syncItem(
  itemId: string,
  deps: PluggyDeps,
  expectedUserId?: string,
): Promise<PluggyItemRow> {
  if (!UUID.test(itemId)) throw new PluggyError("invalid_item", { step: "item" });
  const api = await step("cliente_pluggy", () => deps.api());
  const item = await callPluggy("item", () => api.fetchItem(itemId));
  if (item.id !== itemId) throw new PluggyError("invalid_item", { step: "item" });

  const owner = item.clientUserId;
  if (!owner || (expectedUserId !== undefined && owner !== expectedUserId)) {
    throw new PluggyError("not_owner", { step: "item" });
  }
  const coupleId = await step("perfil", () => deps.store.findCoupleIdForUser(owner));
  if (!coupleId) throw new PluggyError("no_couple", { step: "perfil" });

  const row = toRow(item, coupleId, owner, deps.now?.() ?? new Date());
  await step("gravacao", () => deps.store.upsertItem(row));
  return row;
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
  const row = await syncItem(itemId, deps, userId);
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
