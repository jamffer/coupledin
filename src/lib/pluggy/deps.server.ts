/**
 * Ligações reais do Open Finance: cliente da Pluggy e tabela pluggy_items.
 * Só no servidor (.server.ts). As credenciais vêm de variáveis de ambiente e são lidas
 * dentro das funções, a cada chamada. Nunca vão para o navegador nem para o log.
 */
import process from "node:process";
import { PluggyClient } from "pluggy-sdk";

import { supabaseAdmin } from "@/integrations/supabase/client.server";

import { PluggyError, type PluggyDeps } from "./connect.server";
import type { PluggyApi, PluggyItemStore } from "./types";

let cachedClient: { clientId: string; client: PluggyClient } | undefined;

function pluggyApi(): PluggyApi {
  const clientId = process.env.PLUGGY_CLIENT_ID?.trim();
  const clientSecret = process.env.PLUGGY_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) throw new PluggyError("not_configured");
  // Reusa o cliente: ele guarda a chave de API da Pluggy (vale 2 horas) e a renova sozinho.
  // Trocar as variáveis na Vercel exige novo deploy, que recria o processo.
  if (cachedClient?.clientId !== clientId) {
    cachedClient = { clientId, client: new PluggyClient({ clientId, clientSecret }) };
  }
  return cachedClient.client;
}

const pluggyItemStore: PluggyItemStore = {
  async findCoupleIdForUser(userId) {
    const { data, error } = await supabaseAdmin
      .from("profiles")
      .select("couple_id")
      .eq("id", userId)
      .maybeSingle();
    if (error) throw new Error("profile lookup failed");
    return data?.couple_id ?? null;
  },
  async upsertItem(row) {
    const { error } = await supabaseAdmin
      .from("pluggy_items")
      .upsert(row, { onConflict: "item_id" });
    if (error) throw new Error("pluggy item upsert failed");
  },
  async deleteItem(itemId) {
    const { error } = await supabaseAdmin.from("pluggy_items").delete().eq("item_id", itemId);
    if (error) throw new Error("pluggy item delete failed");
  },
};

export function pluggyDeps(): PluggyDeps {
  return { env: process.env, api: pluggyApi, store: pluggyItemStore };
}
