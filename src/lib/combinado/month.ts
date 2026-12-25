// O mês: livre agora de cada pessoa (R13, R14), uso da próxima fatura (R9) e o fechamento
// com sobras, excessos e faltas do acerto (R17, R18, R21).
import { summarizeMonth } from "./classify";
import { addMonths, assertDate, assertEntryDates, assertMonth } from "./invoice-month";
import {
  assertCents,
  assertNonNegativeCents,
  assertPair,
  type Cents,
  type PersonId,
} from "./money";
import {
  computePlan,
  planShares,
  plannedFixedForMonth,
  splitOverrun,
  type PlannedFixed,
} from "./plan";
import type { Entry, Plan } from "./types";

export type FreeNowInput = {
  plan: Plan;
  entries: readonly Entry[];
  /** "YYYY-MM" */
  month: string;
  /** Excesso pessoal trazido do mês anterior (R17). Zero nesta entrega (decisão 4). */
  carriedExcess?: Record<PersonId, Cents>;
  /** Primeiro mês do casal: adaptação, sem excesso trazido nem levado (R21). */
  isFirstMonth?: boolean;
  /** Aportes feitos no mês, por pessoa (R12). */
  contributions?: Record<PersonId, Cents>;
};

export type PersonFree = {
  planFree: Cents;
  carried: Cents;
  /** Separado por parte: o "De onde veio" mostra uma linha para cada (R14). */
  overrunShare: { fixed: Cents; daily: Cents };
  personal: Cents;
  freeNow: Cents;
  personalEntryIds: string[];
};

export type FreeNowResult = {
  plannedFixed: PlannedFixed;
  contribution: Record<PersonId, Cents>;
  perPerson: Record<PersonId, PersonFree>;
  /** Avaliados em separado: sobra em uma parte não cobre estouro na outra (R14). */
  overrun: { fixed: Cents; daily: Cents };
  parts: {
    fixed: { planned: Cents; used: Cents; entryIds: string[] };
    daily: { planned: Cents; used: Cents; entryIds: string[] };
    future: { planned: Cents; contributed: Cents };
    /** Gastos pagos com metas: reduzem a meta, não o livre (R12). */
    goal: { used: Cents; entryIds: string[] };
  };
  /** "R$ X já usados de janeiro" (R9): compras já feitas que pesam no mês seguinte. */
  nextInvoiceUsed: {
    month: string;
    total: Cents;
    couple: Cents;
    perPerson: Record<PersonId, Cents>;
    entryIds: string[];
  };
  /** Parcelas automáticas (R14) podem fazer o plano do mês não fechar; o número continua visível. */
  warnings: ("plan_short" | "negative_plan_free")[];
};

function perPersonRecord(
  people: readonly [PersonId, PersonId],
  values: Record<PersonId, Cents> | undefined,
  label: string,
  allowNegative = false,
): Record<PersonId, Cents> {
  const result: Record<PersonId, Cents> = { [people[0]]: 0, [people[1]]: 0 };
  for (const [person, value] of Object.entries(values ?? {})) {
    if (!people.includes(person)) throw new RangeError(`${label}: ${person} não é do casal`);
    if (allowNegative) assertCents(value, label);
    else assertNonNegativeCents(value, label);
    result[person] = value;
  }
  return result;
}

const sortedIds = (ids: string[]) => [...ids].sort();

/** R13: o livre de cada pessoa agora, com tudo o que já pesa neste mês. */
export function computeFreeNow(input: FreeNowInput): FreeNowResult {
  const { plan, entries, month } = input;
  assertMonth(month, "mês pedido");
  assertDate(plan.activeSince, "data de início do plano");
  assertEntryDates(entries);
  const base = computePlan(plan);
  if (base.status === "no_income")
    throw new RangeError("sem renda não há plano para calcular o livre");
  const people = plan.people;
  const carried = input.isFirstMonth
    ? perPersonRecord(people, undefined, "excesso trazido")
    : perPersonRecord(people, input.carriedExcess, "excesso trazido");
  const contributions = perPersonRecord(people, input.contributions, "aporte");

  // R14 (decisão 2): parcelas automáticas entram nas Contas fixas do plano deste mês.
  const plannedFixed = plannedFixedForMonth(plan, entries, month);
  const effectivePlan: Plan = { ...plan, fixed: plannedFixed.total };
  const effective = computePlan(effectivePlan);
  const shares = planShares(effectivePlan);
  const warnings: FreeNowResult["warnings"] = [];
  if (effective.status === "short") warnings.push("plan_short");
  if (effective.status === "negative_free") warnings.push("negative_plan_free");

  const summary = summarizeMonth(entries, month, people);
  const overrun = {
    fixed: Math.max(0, summary.fixed.used - plannedFixed.total),
    daily: Math.max(0, summary.daily.used - plan.daily),
  };
  const fixedShare = splitOverrun(plan, overrun.fixed);
  const dailyShare = splitOverrun(plan, overrun.daily);

  const perPerson: Record<PersonId, PersonFree> = {};
  for (const person of people) {
    const overrunShare = { fixed: fixedShare[person], daily: dailyShare[person] };
    const personal = summary.personal[person].used;
    const planFree = shares.free[person];
    perPerson[person] = {
      planFree,
      carried: carried[person],
      overrunShare,
      personal,
      freeNow: planFree - carried[person] - overrunShare.fixed - overrunShare.daily - personal,
      personalEntryIds: sortedIds(summary.personal[person].entryIds),
    };
  }

  // Faixa da próxima fatura: só compras já feitas (antes do dia 1 do mês seguinte).
  const next = addMonths(month, 1);
  const nextSummary = summarizeMonth(
    entries.filter((e) => e.month === next && e.purchaseDate < `${next}-01`),
    next,
    people,
  );
  const couple = nextSummary.fixed.used + nextSummary.daily.used;
  const nextPerPerson = {
    [people[0]]: nextSummary.personal[people[0]].used,
    [people[1]]: nextSummary.personal[people[1]].used,
  };

  return {
    plannedFixed,
    contribution: shares.contribution,
    perPerson,
    overrun,
    parts: {
      fixed: {
        planned: plannedFixed.total,
        used: summary.fixed.used,
        entryIds: sortedIds(summary.fixed.entryIds),
      },
      daily: {
        planned: plan.daily,
        used: summary.daily.used,
        entryIds: sortedIds(summary.daily.entryIds),
      },
      future: {
        planned: plan.future,
        contributed: contributions[people[0]] + contributions[people[1]],
      },
      goal: { used: summary.goal.used, entryIds: sortedIds(summary.goal.entryIds) },
    },
    nextInvoiceUsed: {
      month: next,
      total: couple + nextPerPerson[people[0]] + nextPerPerson[people[1]],
      couple,
      perPerson: nextPerPerson,
      entryIds: sortedIds([
        ...nextSummary.fixed.entryIds,
        ...nextSummary.daily.entryIds,
        ...nextSummary.personal[people[0]].entryIds,
        ...nextSummary.personal[people[1]].entryIds,
      ]),
    },
    warnings,
  };
}

export type Transfer = { from: PersonId; to: PersonId; amount: Cents };

export type CloseMonthInput = FreeNowInput & {
  /** Transferências entre os parceiros no mês (R10 → R18). */
  transfers?: readonly Transfer[];
  /** Pendência do acerto anterior: soma à falta deste mês (R18). */
  previousPending?: Record<PersonId, Cents>;
};

export type CloseMonthResult = {
  freeNow: FreeNowResult;
  /** Livre no fim do mês (pode ser negativo). */
  finalFree: Record<PersonId, Cents>;
  /** Sobra do livre: vai para o Futuro (R17). */
  leftover: Record<PersonId, Cents>;
  /** Excesso que reduz o livre do mês seguinte (R17); zero no primeiro mês (R21). */
  excessToNextMonth: Record<PersonId, Cents>;
  /** Sobra das Contas fixas e do Dia a dia: o app sugere mandar ao Futuro (R17). */
  partLeftover: { fixed: Cents; daily: Cents };
  /** "Cabe a ela" (R18). */
  due: Record<PersonId, Cents>;
  /** "Já saiu" (R18). */
  paid: Record<PersonId, Cents>;
  /** "Falta": > 0 transfere, < 0 recebe (R18). */
  missing: Record<PersonId, Cents>;
  /** Soma das faltas: o que ainda precisa ir para o Futuro. */
  toFuture: Cents;
  /** No primeiro mês, transferências só se os dois quiserem (R21); padrão: não gerar. */
  generateTransfers: boolean;
};

/** R17 e R18: fechamento do mês. Nesta entrega é usado nos testes; a tela vem na entrega 4. */
export function closeMonth(input: CloseMonthInput): CloseMonthResult {
  const freeNow = computeFreeNow(input);
  const { plan, entries, month } = input;
  const people = plan.people;
  const summary = summarizeMonth(entries, month, people);
  if (summary.withoutPayer.length > 0) {
    throw new RangeError(
      `gasto sem pagador não fecha o acerto: ${summary.withoutPayer.join(", ")}`,
    );
  }
  const contributions = perPersonRecord(people, input.contributions, "aporte");
  const pending = perPersonRecord(people, input.previousPending, "pendência", true);

  const sent = perPersonRecord(people, undefined, "transferência");
  const received = perPersonRecord(people, undefined, "transferência");
  for (const t of input.transfers ?? []) {
    if (!people.includes(t.from) || !people.includes(t.to) || t.from === t.to) {
      throw new RangeError("transferência precisa ser entre as duas pessoas do casal");
    }
    assertNonNegativeCents(t.amount, "transferência");
    sent[t.from] += t.amount;
    received[t.to] += t.amount;
  }

  const finalFree: Record<PersonId, Cents> = {};
  const leftover: Record<PersonId, Cents> = {};
  const excessToNextMonth: Record<PersonId, Cents> = {};
  const due: Record<PersonId, Cents> = {};
  const paid: Record<PersonId, Cents> = {};
  const missing: Record<PersonId, Cents> = {};
  for (const person of people) {
    const p = freeNow.perPerson[person];
    finalFree[person] = p.freeNow;
    leftover[person] = Math.max(0, p.freeNow);
    excessToNextMonth[person] = input.isFirstMonth ? 0 : Math.max(0, -p.freeNow);
    // O excesso trazido reduz o livre, mas não entra em "cabe": a pessoa fica com o valor (R17).
    due[person] =
      freeNow.contribution[person] +
      p.overrunShare.fixed +
      p.overrunShare.daily +
      p.personal +
      leftover[person];
    paid[person] = summary.paidBy[person] + contributions[person] + sent[person] - received[person];
    missing[person] = due[person] - paid[person] + pending[person];
  }

  return {
    freeNow,
    finalFree,
    leftover,
    excessToNextMonth,
    partLeftover: {
      fixed: Math.max(0, freeNow.parts.fixed.planned - freeNow.parts.fixed.used),
      daily: Math.max(0, freeNow.parts.daily.planned - freeNow.parts.daily.used),
    },
    due,
    paid,
    missing,
    toFuture: missing[people[0]] + missing[people[1]],
    generateTransfers: !input.isFirstMonth,
  };
}

export type SettlementTransfer = { from: PersonId; to: PersonId | "future"; amount: Cents };

/**
 * Lista curta de transferências do acerto (R18). O app não movimenta dinheiro.
 * Quem recebe é pago primeiro por quem deve; o resto vai para o Futuro.
 * Soma das faltas negativa: algo está mal classificado, o mês vai para "Revisar".
 */
export function settlementTransfers(
  missing: Record<PersonId, Cents>,
  people: readonly [PersonId, PersonId],
): { status: "ok"; transfers: SettlementTransfer[] } | { status: "review"; total: Cents } {
  assertPair(people);
  const [a, b] = people;
  const ma = missing[a];
  const mb = missing[b];
  assertCents(ma, "falta");
  assertCents(mb, "falta");
  const total = ma + mb;
  if (total < 0) return { status: "review", total };

  const transfers: SettlementTransfer[] = [];
  if (ma >= 0 && mb >= 0) {
    transfers.push({ from: a, to: "future", amount: ma }, { from: b, to: "future", amount: mb });
  } else {
    const [payer, receiver] = ma < 0 ? [b, a] : [a, b];
    const owed = -missing[receiver];
    transfers.push(
      { from: payer, to: receiver, amount: owed },
      { from: payer, to: "future", amount: total },
    );
  }
  return { status: "ok", transfers: transfers.filter((t) => t.amount !== 0) };
}
