/**
 * Ligações reais do Open Finance: cliente da Pluggy e tabela pluggy_items.
 * Só no servidor (.server.ts). As credenciais vêm de variáveis de ambiente e são lidas
 * dentro das funções, a cada chamada. Nunca vão para o navegador nem para o log.
 *
 * As falhas viram PluggyError com diagnóstico seguro (nome da variável ausente, status HTTP,
 * código do erro). A etapa é marcada por connect.server.ts.
 */
import process from "node:process";
import { PluggyClient } from "pluggy-sdk";

import { supabaseAdmin } from "@/integrations/supabase/client.server";

import type { PluggyDeps } from "./connect.server";
import {
  missingDbVariable,
  PluggyError,
  supabaseFailure,
} from "./errors";
import { personalAccessFromEnv } from "./config";
import type { PluggyApi, PluggyItemStore } from "./types";

let cachedClient: { clientId: string; client: PluggyClient } | undefined;
// Um cliente por credencial pessoal (Meu Pluggy), reaproveitado entre chamadas.
const personalClients = new Map<string, { secret: string; client: PluggyClient }>();

function personalClient(clientId: string, clientSecret: string): PluggyApi {
  const cached = personalClients.get(clientId);
  if (cached && cached.secret === clientSecret) return cached.client as unknown as PluggyApi;
  const client = new PluggyClient({ clientId, clientSecret });
  personalClients.set(clientId, { secret: clientSecret, client });
  return client as unknown as PluggyApi;
}

let warnedProblems = "";
function personalEntries() {
  const { entries, problems } = personalAccessFromEnv(process.env);
  const key = problems.join(",");
  if (key && key !== warnedProblems) {
    warnedProblems = key;
    // Só os nomes das variáveis, nunca os valores.
    console.warn(`[pluggy] uso pessoal ignorado, variável inválida: ${key}`);
  }
  return entries;
}

/** Cliente para um item: a credencial pessoal da dona dele, ou a credencial do app. */
function apiFor(itemId?: string): PluggyApi {
  if (itemId) {
    const id = itemId.toLowerCase();
    const entry = personalEntries().find((e) => e.itemIds.includes(id));
    if (entry) return personalClient(entry.clientId, entry.clientSecret);
  }
  return pluggyApi();
}

/** Lista ("a","b") para o filtro in do PostgREST. Ids da Pluggy não têm aspas. */
function inList(ids: string[]): string {
  return `(${ids.map((id) => `"${id.replace(/"/g, "")}"`).join(",")})`;
}

function pluggyApi(): PluggyApi {
  const clientId = process.env.PLUGGY_CLIENT_ID?.trim();
  const clientSecret = process.env.PLUGGY_CLIENT_SECRET?.trim();
  if (!clientId) throw new PluggyError("not_configured", { variable: "PLUGGY_CLIENT_ID" });
  if (!clientSecret) throw new PluggyError("not_configured", { variable: "PLUGGY_CLIENT_SECRET" });
  // Reusa o cliente: ele guarda a chave de API da Pluggy (vale 2 horas) e a renova sozinho.
  // Trocar as variáveis na Vercel exige novo deploy, que recria o processo.
  if (cachedClient?.clientId !== clientId) {
    cachedClient = { clientId, client: new PluggyClient({ clientId, clientSecret }) };
  }
  return cachedClient.client as unknown as PluggyApi;
}

/**
 * Cliente do banco com a chave de serviço. Confere as variáveis antes, para o erro dizer
 * qual falta (o supabaseAdmin só lançaria um Error genérico).
 */
function db() {
  const variable = missingDbVariable(process.env);
  if (variable) {
    throw new PluggyError(variable === "SUPABASE_URL" ? "db_url_missing" : "db_key_missing", {
      variable,
    });
  }
  return supabaseAdmin;
}

const pluggyItemStore: PluggyItemStore = {
  async findCoupleIdForUser(userId) {
    const { data, error, status } = await db()
      .from("profiles")
      .select("couple_id")
      .eq("id", userId)
      .maybeSingle();
    if (error) throw supabaseFailure(error, status);
    return data?.couple_id ?? null;
  },
  async upsertItem(row) {
    const { error, status } = await db()
      .from("pluggy_items")
      .upsert(row, { onConflict: "item_id" });
    if (error) throw supabaseFailure(error, status);
  },
  async deleteItem(itemId) {
    const { error, status } = await db().from("pluggy_items").delete().eq("item_id", itemId);
    if (error) throw supabaseFailure(error, status);
  },
  async listCoupleItems(coupleId) {
    const { data, error, status } = await db()
      .from("pluggy_items")
      .select("item_id, data_synced_at, connector_name")
      .eq("couple_id", coupleId);
    if (error) throw supabaseFailure(error, status);
    return (data ?? []) as {
      item_id: string;
      data_synced_at: string | null;
      connector_name: string | null;
    }[];
  },
  async replaceAccounts(ref, rows) {
    await replaceRows("pluggy_accounts", "account_id", ref.itemId, rows, (r) => r.account_id);
  },
  async replaceInvestments(ref, rows) {
    if (rows.length === 0) {
      // Leitura feita e nenhum investimento: tudo foi resgatado.
      const { error, status } = await db()
        .from("pluggy_investments")
        .delete()
        .eq("item_id", ref.itemId);
      if (error) throw supabaseFailure(error, status);
      return;
    }
    await replaceRows("pluggy_investments", "investment_id", ref.itemId, rows, (r) => r.investment_id);
  },
  async linkedCards(itemId) {
    const { data, error, status } = await db()
      .from("pluggy_accounts")
      .select("account_id, card_id")
      .eq("item_id", itemId)
      .not("card_id", "is", null);
    if (error) throw supabaseFailure(error, status);
    return Object.fromEntries(
      ((data ?? []) as { account_id: string; card_id: string | null }[])
        .filter((r) => r.card_id)
        .map((r) => [r.account_id, r.card_id as string]),
    );
  },
  async addImportItems(ref, label, rows) {
    const client = db();
    // O que já está na fila (pendente, confirmado ou ignorado) não volta.
    const known = new Set<string>();
    for (let i = 0; i < rows.length; i += 200) {
      const ids = rows.slice(i, i + 200).map((r) => r.external_id);
      const { data, error, status } = await client
        .from("import_items")
        .select("external_id")
        .eq("couple_id", ref.coupleId)
        .in("external_id", ids);
      if (error) throw supabaseFailure(error, status);
      for (const r of (data ?? []) as { external_id: string }[]) known.add(r.external_id);
    }
    const fresh = rows.filter((r) => !known.has(r.external_id));
    if (fresh.length === 0) return 0;

    const batch = await client
      .from("import_batches")
      .insert({
        couple_id: ref.coupleId,
        created_by: ref.ownerId,
        file_name: label,
        target: "account",
        item_count: fresh.length,
      })
      .select("id")
      .single();
    if (batch.error) throw supabaseFailure(batch.error, batch.status);
    const batchId = (batch.data as { id: string }).id;

    // ignoreDuplicates: se outra leitura gravou ao mesmo tempo, o banco descarta a repetida.
    const saved = await client
      .from("import_items")
      .upsert(fresh.map((r) => ({ ...r, batch_id: batchId })) as never, {
        onConflict: "couple_id,external_id",
        ignoreDuplicates: true,
      })
      .select("id");
    if (saved.error) throw supabaseFailure(saved.error, saved.status);
    return ((saved.data ?? []) as unknown[]).length;
  },
  async markDataSynced(itemId, at) {
    const { error, status } = await db()
      .from("pluggy_items")
      .update({ data_synced_at: at })
      .eq("item_id", itemId);
    if (error) throw supabaseFailure(error, status);
  },
};

/** Grava as linhas do item e apaga as do mesmo item que não vieram. Lista vazia: não mexe. */
async function replaceRows<T extends object>(
  table: "pluggy_accounts" | "pluggy_investments",
  key: "account_id" | "investment_id",
  itemId: string,
  rows: T[],
  idOf: (row: T) => string,
) {
  if (rows.length === 0) return;
  const client = db();
  const saved = await client.from(table).upsert(rows as never, { onConflict: key });
  if (saved.error) throw supabaseFailure(saved.error, saved.status);
  const removed = await client
    .from(table)
    .delete()
    .eq("item_id", itemId)
    .not(key, "in", inList(rows.map(idOf)));
  if (removed.error) throw supabaseFailure(removed.error, removed.status);
}

export function pluggyDeps(): PluggyDeps {
  return {
    env: process.env,
    api: apiFor,
    store: pluggyItemStore,
    // Só ids e donos: as credenciais ficam aqui dentro.
    personalItems: () =>
      personalEntries().flatMap((e) => e.itemIds.map((itemId) => ({ itemId, userId: e.userId }))),
  };
}
