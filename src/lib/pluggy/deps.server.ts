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
import type { PluggyApi, PluggyItemStore } from "./types";

let cachedClient: { clientId: string; client: PluggyClient } | undefined;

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
  return cachedClient.client;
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
};

export function pluggyDeps(): PluggyDeps {
  return { env: process.env, api: pluggyApi, store: pluggyItemStore };
}
