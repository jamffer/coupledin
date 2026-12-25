// Converte linhas do banco no formato do cálculo (Task 5). Só conversão: nenhuma regra de
// dinheiro além de reais → centavos e do mês do cartão pelo vencimento (R9).
import { dueMonthFromBillingDate } from "./invoice-month";
import { toCents, type Cents, type PersonId } from "./money";
import type { Entry, Part } from "./types";

export type TransactionRow = {
  id: string;
  /** Reais, como no banco: negativo = gasto, positivo = entrada ou estorno. */
  amount: number;
  type: string;
  part: string | null;
  owner_id: string | null;
  responsible_id: string | null;
  date: string;
  billing_date: string | null;
  card_id: string | null;
  description: string;
  installment_index: number | null;
  installment_count: number | null;
};

export type CardRow = { id: string; closing_day: number | null; due_day: number | null };

export type ContributionRow = { contributor_id: string | null; amount: number; date: string };

const PARTS: readonly Part[] = ["fixed", "daily", "personal", "goal", "neutral"];
const DATE = /^\d{4}-\d{2}-\d{2}/;

/**
 * Lançamento sem parte, com parte desconhecida ou com valor ou data que não dá para ler vai
 * para "Revisar": a tela mostra o aviso em vez de um número errado, e nunca quebra.
 */
export function transactionsToEntries(
  rows: readonly TransactionRow[],
  cards: readonly CardRow[],
): { entries: Entry[]; review: string[]; reviewMonths: Record<string, string | null> } {
  const cardById = new Map(cards.map((c) => [c.id, c]));
  const entries: Entry[] = [];
  const review: string[] = [];
  const reviewMonths: Record<string, string | null> = {};
  for (const row of rows) {
    const entry = toEntry(row, cardById);
    if (entry) {
      entries.push(entry);
      continue;
    }
    review.push(row.id);
    // Mês em que pesaria, para o aviso "Revisar" contar só o mês mostrado. Nulo se ilegível.
    reviewMonths[row.id] = DATE.test(row.date ?? "") ? entryMonth(row, cardById, row.date.slice(0, 10)) : null;
  }
  return { entries, review, reviewMonths };
}

function toEntry(row: TransactionRow, cards: Map<string, CardRow>): Entry | null {
  if (!row.part || !PARTS.includes(row.part as Part)) return null;
  if (!DATE.test(row.date ?? "")) return null;
  let cents: Cents;
  try {
    cents = -toCents(row.amount);
  } catch {
    return null;
  }
  const purchaseDate = row.date.slice(0, 10);
  const month = entryMonth(row, cards, purchaseDate);
  if (!month) return null;

  const entry: Entry = { id: row.id, amount: cents === 0 ? 0 : cents, part: row.part as Part, month, purchaseDate };
  if (row.owner_id) entry.owner = row.owner_id;
  if (row.responsible_id) entry.payer = row.responsible_id;
  if (row.installment_index && row.installment_count) {
    entry.installment = {
      index: row.installment_index,
      count: row.installment_count,
      label: row.description.replace(/\s*\(\d+\/\d+\)\s*$/, ""),
    };
  }
  return entry;
}

function entryMonth(row: TransactionRow, cards: Map<string, CardRow>, purchaseDate: string): string | null {
  const billing = row.billing_date && DATE.test(row.billing_date) ? row.billing_date.slice(0, 10) : null;
  if (row.card_id && billing) {
    const card = cards.get(row.card_id);
    if (card?.closing_day && card.due_day) {
      try {
        return dueMonthFromBillingDate(billing, card.closing_day, card.due_day);
      } catch {
        return null;
      }
    }
    return billing.slice(0, 7);
  }
  return purchaseDate.slice(0, 7);
}

/** Aportes do mês por pessoa (R12). Quem saiu do casal não entra. */
export function contributionsByPerson(
  rows: readonly ContributionRow[],
  month: string,
  people: readonly [PersonId, PersonId],
): Record<PersonId, Cents> {
  const out: Record<PersonId, Cents> = { [people[0]]: 0, [people[1]]: 0 };
  for (const row of rows) {
    if (!row.contributor_id || !people.includes(row.contributor_id)) continue;
    if (!row.date?.startsWith(month)) continue;
    try {
      out[row.contributor_id] += toCents(row.amount);
    } catch {
      // valor ilegível: o banco já recusa (CHECK amount > 0); ignorar não inventa dinheiro.
    }
  }
  return out;
}
