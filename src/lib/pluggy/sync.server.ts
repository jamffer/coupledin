/**
 * Leitura dos dados de um item da Pluggy (contas, saldos e investimentos) e conversão para as
 * linhas do banco. Sem rede nem banco aqui: a Pluggy e a tabela entram como argumentos.
 *
 * Privacidade: do número da conta só guardamos os 4 últimos dígitos; nome e CPF do titular não
 * são lidos.
 */
import type {
  ItemRef,
  PluggyAccountRow,
  PluggyAccountSummary,
  PluggyApi,
  PluggyInvestmentRow,
  PluggyInvestmentSummary,
  PluggyItemStore,
} from "./types";

const cut = (value: string | null | undefined, max: number) =>
  value ? value.slice(0, max) : null;

/** Valor em reais arredondado a centavos (null fica null). */
const money = (value: number | null | undefined) =>
  typeof value === "number" && Number.isFinite(value) ? Math.round(value * 100) / 100 : null;

/** Data da Pluggy (Date ou texto ISO, sempre meia-noite UTC) para AAAA-MM-DD. */
export function isoDay(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
}

function last4(number: string | null | undefined): string | null {
  const digits = (number ?? "").replace(/\D/g, "");
  return digits ? digits.slice(-4) : null;
}

export function toAccountRow(a: PluggyAccountSummary, ref: ItemRef, now: Date): PluggyAccountRow {
  return {
    account_id: a.id,
    item_id: ref.itemId,
    couple_id: ref.coupleId,
    owner_id: ref.ownerId,
    type: cut(a.type, 20) || "BANK",
    subtype: cut(a.subtype, 40),
    name: cut(a.marketingName || a.name, 200) || "Conta",
    number_last4: last4(a.number),
    balance: money(a.balance) ?? 0,
    currency_code: cut(a.currencyCode, 3) || "BRL",
    credit_limit: money(a.creditData?.creditLimit),
    available_credit_limit: money(a.creditData?.availableCreditLimit),
    bill_close_date: isoDay(a.creditData?.balanceCloseDate),
    bill_due_date: isoDay(a.creditData?.balanceDueDate),
    updated_at: now.toISOString(),
  };
}

export function toInvestmentRow(
  i: PluggyInvestmentSummary,
  ref: ItemRef,
  now: Date,
): PluggyInvestmentRow {
  return {
    investment_id: i.id,
    item_id: ref.itemId,
    couple_id: ref.coupleId,
    owner_id: ref.ownerId,
    name: cut(i.name, 200) || "Investimento",
    code: cut(i.code, 40),
    type: cut(i.type, 30) || "OTHER",
    subtype: cut(i.subtype, 40),
    balance: money(i.balance) ?? 0,
    amount_original: money(i.amountOriginal),
    amount_profit: money(i.amountProfit),
    currency_code: cut(i.currencyCode, 3) || "BRL",
    status: cut(i.status, 30),
    due_date: isoDay(i.dueDate),
    institution: cut(i.institution?.name, 200),
    rate: typeof i.rate === "number" && Number.isFinite(i.rate) ? i.rate : null,
    rate_type: cut(i.rateType, 40),
    updated_at: now.toISOString(),
  };
}

const PAGE_SIZE = 500;
const MAX_PAGES = 20;

export async function fetchAllInvestments(
  api: PluggyApi,
  itemId: string,
): Promise<PluggyInvestmentSummary[]> {
  const all: PluggyInvestmentSummary[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const res = await api.fetchInvestments(itemId, undefined, { page, pageSize: PAGE_SIZE });
    all.push(...res.results);
    if (!res.totalPages || page >= res.totalPages) break;
  }
  return all;
}

export type DataStep = <T>(name: "contas" | "investimentos", fn: () => Promise<T>) => Promise<T>;

/**
 * Lê contas e investimentos e grava. Uma lista de contas vazia (autorização vencida ou banco
 * fora do ar) não apaga nada do que já estava guardado e não conta como leitura feita.
 * Devolve as contas lidas (a parte 2 usa para buscar os lançamentos).
 */
export async function syncAccountsAndInvestments(
  ref: ItemRef,
  api: PluggyApi,
  store: PluggyItemStore,
  now: Date,
  call: DataStep,
): Promise<PluggyAccountSummary[]> {
  const accounts = (await call("contas", () => api.fetchAccounts(ref.itemId))).results;
  if (accounts.length === 0) return [];
  await call("contas", () =>
    store.replaceAccounts(ref, accounts.map((a) => toAccountRow(a, ref, now))),
  );

  const investments = await call("investimentos", () => fetchAllInvestments(api, ref.itemId));
  await call("investimentos", () =>
    store.replaceInvestments(ref, investments.map((i) => toInvestmentRow(i, ref, now))),
  );
  return accounts;
}
