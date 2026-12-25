/**
 * Lançamentos da Pluggy para a fila "Revisar" (import_items). Nada vira lançamento do casal
 * sem alguém confirmar. O id da Pluggy vira external_id 'pluggy:<id>': o banco recusa
 * duplicata na fila e nos lançamentos.
 *
 * Sinal (fonte: https://docs.pluggy.ai/docs/transactions, lida em 25/12/2026):
 * - cartão: valor positivo é compra; negativo é pagamento da fatura ou crédito.
 * - conta: o campo type diz a direção (DEBIT = saída, CREDIT = entrada).
 * Na fila, negativo = saída e positivo = entrada, como no extrato importado.
 */
import { isoDay } from "./sync.server";
import type {
  ImportHint,
  ItemRef,
  PluggyAccountSummary,
  PluggyImportItemRow,
  PluggyImportStore,
  PluggyTransactionsApi,
  PluggyTransactionSummary,
} from "./types";

/** Janela de leitura: cobre a fatura aberta e a anterior. */
export const TRANSACTION_DAYS = 45;

// Nomes das categorias da Pluggy (árvore em
// https://docs.pluggy.ai/en/docs/products/transaction-categorization). A doc não publica os ids.
const BILL_PAYMENT = /^credit card payment$/i;
const OWN_TRANSFER = /^same person transfer/i;
const INVESTMENT =
  /^(investments|automatic investment|fixed income|mutual funds|variable income|margin|pension)$/i;

/** Dica do banco para a tela sugerir "não é gasto" (R10). */
export function classifyHint(tx: PluggyTransactionSummary): ImportHint | null {
  const category = (tx.category ?? "").trim();
  const operation = (tx.operationType ?? "").toUpperCase();
  if (operation === "PAGAMENTO_FATURA" || BILL_PAYMENT.test(category)) return "bill_payment";
  if (OWN_TRANSFER.test(category)) return "own_transfer";
  if (operation === "RESGATE_APLIC_FINANCEIRA" || INVESTMENT.test(category)) return "investment";
  return null;
}

const cents = (value: number) => Math.round(value * 100) / 100;

export function toImportItem(
  tx: PluggyTransactionSummary,
  account: PluggyAccountSummary,
  ref: ItemRef,
  cardId: string | null,
): PluggyImportItemRow | null {
  // Pendente pode mudar de id ao compensar: entra só quando compensado.
  if (tx.status === "PENDING") return null;
  const raw =
    typeof tx.amountInAccountCurrency === "number" ? tx.amountInAccountCurrency : tx.amount;
  if (typeof raw !== "number" || !Number.isFinite(raw) || raw === 0) return null;
  const date = isoDay(tx.date);
  if (!date || !tx.id) return null;

  const isCard = account.type === "CREDIT";
  let hint = classifyHint(tx);
  let amount: number;
  if (isCard) {
    amount = -raw; // compra positiva na Pluggy vira saída
    // No cartão, operação "PAGAMENTO" também é pagamento da fatura.
    if (amount > 0 && (tx.operationType ?? "").toUpperCase() === "PAGAMENTO") hint = "bill_payment";
  } else {
    amount = tx.type === "CREDIT" ? Math.abs(raw) : -Math.abs(raw);
  }

  return {
    couple_id: ref.coupleId,
    external_id: `pluggy:${tx.id}`.slice(0, 200),
    date,
    description: (tx.description || "Lançamento do banco").trim().slice(0, 300),
    amount: cents(amount),
    target: isCard ? "card" : "account",
    card_id: isCard ? cardId : null,
    responsible_id: ref.ownerId,
    pluggy_account_id: account.id,
    hint,
  };
}

export type TransactionsStep = <T>(name: "lancamentos", fn: () => Promise<T>) => Promise<T>;

/** Lê os lançamentos recentes de cada conta e manda os novos para a fila. Devolve quantos entraram. */
export async function syncTransactions(
  ref: ItemRef,
  accounts: PluggyAccountSummary[],
  api: PluggyTransactionsApi,
  store: PluggyImportStore,
  now: Date,
  call: TransactionsStep,
  connectorName: string,
): Promise<number> {
  const dateTo = isoDay(now) as string;
  const dateFrom = isoDay(new Date(now.getTime() - TRANSACTION_DAYS * 86_400_000)) as string;
  const linked = await call("lancamentos", () => store.linkedCards(ref.itemId));

  const rows = new Map<string, PluggyImportItemRow>();
  for (const account of accounts) {
    const list = await call("lancamentos", () =>
      api.fetchAllTransactions(account.id, { dateFrom, dateTo }),
    );
    for (const tx of list) {
      const row = toImportItem(tx, account, ref, linked[account.id] ?? null);
      if (row && !rows.has(row.external_id)) rows.set(row.external_id, row);
    }
  }
  if (rows.size === 0) return 0;
  return call("lancamentos", () =>
    store.addImportItems(ref, `Open Finance: ${connectorName}`.slice(0, 200), [...rows.values()]),
  );
}
