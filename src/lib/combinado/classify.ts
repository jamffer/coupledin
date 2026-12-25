// Onde cada movimento entra (R7, R10, R11, R12) e a soma do mês por parte, por dono e
// por pagador (R8). Cada lançamento entra em um único lugar, uma única vez.
import { assertEntryDates, assertMonth } from "./invoice-month";
import { assertCents, assertPair, type Cents, type PersonId } from "./money";
import type { Entry, Part } from "./types";

export type Movement = {
  kind:
    | "expense"
    | "refund"
    | "invoice_payment"
    | "own_transfer"
    | "partner_transfer"
    | "investment"
    | "investment_yield";
  /** "Do casal ou seu?" (R7). */
  scope?: "couple" | "personal";
  /** Do casal, com valor esperado todo mês (aluguel, luz). */
  expectedMonthly?: boolean;
  /** Número de parcelas; mais de 1 = parcelado. */
  installments?: number;
  /** Pago com dinheiro de uma meta (R12). */
  paidWithGoal?: boolean;
  /** Pagamento de fatura de um cartão cujas compras estão no app (R10). */
  invoiceInApp?: boolean;
  /** Estorno: a parte do gasto original (R11). */
  originalPart?: Part;
};

export type Classification =
  | { kind: "entry"; part: Part }
  /** Transferência entre os parceiros: entra no acerto (R18). */
  | { kind: "transfer" }
  /** Aplicação em investimento: aporte no Futuro (R12). */
  | { kind: "contribution" }
  /** Rendimento: não altera o livre (R12). */
  | { kind: "ignore" }
  | { kind: "review"; reason: "missing_scope" | "invoice_not_in_app" | "refund_without_original" };

export function classifyMovement(movement: Movement): Classification {
  switch (movement.kind) {
    case "expense":
      if (movement.paidWithGoal) return { kind: "entry", part: "goal" };
      if (movement.scope === "personal") return { kind: "entry", part: "personal" };
      if (movement.scope === "couple") {
        const installments = movement.installments ?? 1;
        return {
          kind: "entry",
          part: movement.expectedMonthly || installments > 1 ? "fixed" : "daily",
        };
      }
      return { kind: "review", reason: "missing_scope" };
    case "refund":
      return movement.originalPart
        ? { kind: "entry", part: movement.originalPart }
        : { kind: "review", reason: "refund_without_original" };
    case "invoice_payment":
      // Sem as compras no app, o pagamento é o único registro: a pessoa revisa (R10).
      return movement.invoiceInApp
        ? { kind: "entry", part: "neutral" }
        : { kind: "review", reason: "invoice_not_in_app" };
    case "own_transfer":
      return { kind: "entry", part: "neutral" };
    case "partner_transfer":
      return { kind: "transfer" };
    case "investment":
      return { kind: "contribution" };
    case "investment_yield":
      return { kind: "ignore" };
  }
}

export type Bucket = { used: Cents; entryIds: string[] };

export type MonthSummary = {
  fixed: Bucket;
  daily: Bucket;
  goal: Bucket;
  neutral: Bucket;
  /** Gastos pessoais por DONO (R8). */
  personal: Record<PersonId, Bucket>;
  /** Contas fixas + Dia a dia + pessoais por quem pagou (para o acerto, R18). */
  paidBy: Record<PersonId, Cents>;
  /** Gastos sem pagador informado (o acerto não fecha sem eles). */
  withoutPayer: string[];
};

const PARTS: Part[] = ["fixed", "daily", "personal", "goal", "neutral"];

/** Soma os lançamentos de `month` em cada parte. Recusa dados que fariam contar errado. */
export function summarizeMonth(
  entries: readonly Entry[],
  month: string,
  people: readonly [PersonId, PersonId],
): MonthSummary {
  assertPair(people);
  assertMonth(month, "mês pedido");
  // Todos os lançamentos, não só os do mês: um mês mal escrito não pode sumir da soma.
  assertEntryDates(entries);
  const empty = (): Bucket => ({ used: 0, entryIds: [] });
  const summary: MonthSummary = {
    fixed: empty(),
    daily: empty(),
    goal: empty(),
    neutral: empty(),
    personal: { [people[0]]: empty(), [people[1]]: empty() },
    paidBy: { [people[0]]: 0, [people[1]]: 0 },
    withoutPayer: [],
  };
  const isMember = (p: PersonId | undefined) => p !== undefined && people.includes(p);
  const seen = new Set<string>();

  for (const e of entries) {
    if (seen.has(e.id)) throw new RangeError(`lançamento repetido: ${e.id}`);
    seen.add(e.id);
    if (e.month !== month) continue;
    assertCents(e.amount, `valor do lançamento ${e.id}`);
    if (!PARTS.includes(e.part))
      throw new RangeError(`parte inválida em ${e.id}: ${String(e.part)}`);
    if (e.payer !== undefined && !isMember(e.payer))
      throw new RangeError(`pagador de fora do casal em ${e.id}`);

    let bucket: Bucket;
    if (e.part === "personal") {
      if (!isMember(e.owner))
        throw new RangeError(`gasto pessoal ${e.id} precisa de um dono do casal`);
      bucket = summary.personal[e.owner!];
    } else {
      bucket = summary[e.part];
    }
    bucket.used += e.amount;
    bucket.entryIds.push(e.id);

    // Pagamento de fatura e gasto pago com meta não são "já saiu" do acerto (R10, R12).
    if (e.part === "fixed" || e.part === "daily" || e.part === "personal") {
      if (e.payer === undefined) summary.withoutPayer.push(e.id);
      else summary.paidBy[e.payer] += e.amount;
    }
  }
  return summary;
}
