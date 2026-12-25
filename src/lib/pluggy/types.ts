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
export interface PluggyApi extends PluggyTransactionsApi {
  createConnectToken(
    itemId?: string,
    options?: ConnectTokenOptions,
  ): Promise<{ accessToken: string }>;
  fetchItem(id: string): Promise<PluggyItemSummary>;
  fetchAccounts(itemId: string): Promise<{ results: PluggyAccountSummary[] }>;
  fetchInvestments(
    itemId: string,
    type?: undefined,
    options?: { page?: number; pageSize?: number },
  ): Promise<{ results: PluggyInvestmentSummary[]; totalPages?: number }>;
}

type PluggyDate = Date | string | null | undefined;

/** Só os campos da conta (Account da Pluggy) que o app usa. Nome e CPF do titular não entram. */
export type PluggyAccountSummary = {
  id: string;
  itemId: string;
  type: string;
  subtype?: string | null;
  number?: string | null;
  balance: number;
  name: string;
  marketingName?: string | null;
  currencyCode?: string | null;
  creditData?: {
    creditLimit?: number | null;
    availableCreditLimit?: number | null;
    balanceCloseDate?: PluggyDate;
    balanceDueDate?: PluggyDate;
  } | null;
};

/** Só os campos do investimento (Investment da Pluggy) que o app usa. */
export type PluggyInvestmentSummary = {
  id: string;
  itemId: string;
  name: string;
  code?: string | null;
  type: string;
  subtype?: string | null;
  balance: number;
  amountOriginal?: number | null;
  amountProfit?: number | null;
  currencyCode?: string | null;
  status?: string | null;
  dueDate?: PluggyDate;
  institution?: { name?: string | null } | null;
  rate?: number | null;
  rateType?: string | null;
};

/** De quem é e em que casal fica um item. */
export type ItemRef = { itemId: string; coupleId: string; ownerId: string };

/** Linha de public.pluggy_accounts. */
export type PluggyAccountRow = {
  account_id: string;
  item_id: string;
  couple_id: string;
  owner_id: string;
  type: string;
  subtype: string | null;
  name: string;
  number_last4: string | null;
  balance: number;
  currency_code: string;
  credit_limit: number | null;
  available_credit_limit: number | null;
  bill_close_date: string | null;
  bill_due_date: string | null;
  updated_at: string;
};

/** Linha de public.pluggy_investments. */
export type PluggyInvestmentRow = {
  investment_id: string;
  item_id: string;
  couple_id: string;
  owner_id: string;
  name: string;
  code: string | null;
  type: string;
  subtype: string | null;
  balance: number;
  amount_original: number | null;
  amount_profit: number | null;
  currency_code: string;
  status: string | null;
  due_date: string | null;
  institution: string | null;
  rate: number | null;
  rate_type: string | null;
  updated_at: string;
};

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

export interface PluggyItemStore extends PluggyImportStore {
  findCoupleIdForUser(userId: string): Promise<string | null>;
  upsertItem(row: PluggyItemRow): Promise<void>;
  deleteItem(itemId: string): Promise<void>;
  /** Conexões já guardadas do casal e quando os dados foram lidos pela última vez. */
  listCoupleItems(
    coupleId: string,
  ): Promise<{ item_id: string; data_synced_at: string | null; connector_name: string | null }[]>;
  /** Grava as contas do item e apaga as que o banco não devolve mais. Lista vazia: não mexe. */
  replaceAccounts(ref: ItemRef, rows: PluggyAccountRow[]): Promise<void>;
  /**
   * Grava os investimentos do item e apaga os que o banco não devolve mais. Só é chamado depois
   * de uma leitura bem-sucedida: lista vazia quer dizer tudo resgatado, e apaga os do item.
   */
  replaceInvestments(ref: ItemRef, rows: PluggyInvestmentRow[]): Promise<void>;
  markDataSynced(itemId: string, at: string): Promise<void>;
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
  // Lançamentos novos ou alterados: relê o item (contas e fila Revisar).
  "transactions/created",
  "transactions/updated",
] as const;

export type PluggyItemEvent = {
  event: (typeof PLUGGY_ITEM_EVENTS)[number];
  itemId: string;
};

/** Lançamento como a Pluggy devolve (só os campos que o app usa). */
export type PluggyTransactionSummary = {
  id: string;
  date: Date | string;
  description: string;
  type: "DEBIT" | "CREDIT" | string;
  amount: number;
  amountInAccountCurrency?: number | null;
  status?: "PENDING" | "POSTED" | string | null;
  category?: string | null;
  operationType?: string | null;
};

export type ImportHint = "bill_payment" | "own_transfer" | "investment";

/** Linha de public.import_items vinda da Pluggy (vai para a fila Revisar). */
export type PluggyImportItemRow = {
  couple_id: string;
  external_id: string;
  date: string;
  description: string;
  amount: number;
  target: "account" | "card";
  card_id: string | null;
  responsible_id: string;
  pluggy_account_id: string;
  hint: ImportHint | null;
};

/** Parte da Pluggy usada para ler lançamentos. */
export type PluggyTransactionsApi = {
  fetchAllTransactions(
    accountId: string,
    options: { dateFrom: string; dateTo: string },
  ): Promise<PluggyTransactionSummary[]>;
};

/** Parte do banco usada para a fila Revisar. */
export type PluggyImportStore = {
  /** Conta do banco → cartão do app ligado (só os ligados). */
  linkedCards(itemId: string): Promise<Record<string, string>>;
  /** Grava os itens novos (ignora os que já existem) e devolve quantos entraram. */
  addImportItems(ref: ItemRef, label: string, rows: PluggyImportItemRow[]): Promise<number>;
};
