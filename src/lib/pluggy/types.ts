/** Só os campos do Item da Pluggy que o app usa (o tipo completo está em pluggy-sdk). */
export type PluggyItemSummary = {
  id: string;
  clientUserId: string | null;
  status: string;
  executionStatus?: string | null;
  error?: { code?: string | null } | null;
  connector?: { id?: number | null; name?: string | null } | null;
};

export type ConnectTokenOptions = {
  clientUserId?: string;
  avoidDuplicates?: boolean;
  webhookUrl?: string;
};

/** O pedaço do PluggyClient que o app chama. Mesma assinatura de pluggy-sdk 0.98. */
export interface PluggyApi {
  createConnectToken(
    itemId?: string,
    options?: ConnectTokenOptions,
  ): Promise<{ accessToken: string }>;
  fetchItem(id: string): Promise<PluggyItemSummary>;
}

/** Linha da tabela public.pluggy_items. */
export type PluggyItemRow = {
  item_id: string;
  couple_id: string;
  connected_by: string;
  connector_id: number | null;
  connector_name: string | null;
  status: string;
  execution_status: string | null;
  error_code: string | null;
  updated_at: string;
};

export interface PluggyItemStore {
  findCoupleIdForUser(userId: string): Promise<string | null>;
  upsertItem(row: PluggyItemRow): Promise<void>;
  deleteItem(itemId: string): Promise<void>;
}

/** Eventos de item que o webhook trata. Os outros recebem 200 e são ignorados. */
export const PLUGGY_ITEM_EVENTS = [
  "item/created",
  "item/updated",
  "item/error",
  "item/deleted",
  "item/waiting_user_input",
  "item/waiting_user_action",
  "item/login_succeeded",
] as const;

export type PluggyItemEvent = {
  event: (typeof PLUGGY_ITEM_EVENTS)[number];
  itemId: string;
};
