// Plano do casal: contribuições e livre do plano (R1, R4), limites (R6), divisão do que
// foge do plano (R5) e Contas fixas do plano no mês com parcelas automáticas (R14, decisão 2).
import { assertDate, assertEntryDates, assertMonth } from "./invoice-month";
import {
  assertCents,
  assertNonNegativeCents,
  assertPair,
  mulDivHalfUp,
  splitByWeights,
  type Cents,
  type PersonId,
} from "./money";
import type { DivisionModel, Entry, Plan } from "./types";

export type PlanShares = { contribution: Record<PersonId, Cents>; free: Record<PersonId, Cents> };

export type PlanResult =
  | ({ status: "ok"; coupleFree: Cents; suggestions: DivisionModel[] } & PlanShares)
  | { status: "no_income" }
  | { status: "short"; missing: Cents }
  | ({ status: "negative_free"; person: PersonId; suggestions: DivisionModel[] } & PlanShares);

/** O plano sem a data de início, para simular formas de divisão na configuração. */
export type PlanInput = Omit<Plan, "activeSince"> & { activeSince?: string };

const MODELS: DivisionModel[] = ["proportional", "equal", "equal_leftover"];

function validate(plan: PlanInput) {
  assertPair(plan.people);
  if (!MODELS.includes(plan.model))
    throw new RangeError(`forma de divisão inválida: ${String(plan.model)}`);
  for (const person of plan.people)
    assertNonNegativeCents(plan.incomes?.[person], `renda de ${person}`);
  if (Object.keys(plan.incomes).length !== 2)
    throw new RangeError("as rendas devem ser só das duas pessoas do casal");
  assertNonNegativeCents(plan.fixed, "Contas fixas");
  assertNonNegativeCents(plan.daily, "Dia a dia");
  assertNonNegativeCents(plan.future, "Futuro");
}

const totalIncome = (plan: PlanInput) =>
  plan.incomes[plan.people[0]] + plan.incomes[plan.people[1]];
const totalParts = (plan: PlanInput) => plan.fixed + plan.daily + plan.future;

/**
 * Contribuição e livre do plano de cada pessoa, sem checar os limites da R6.
 * Exige alguma renda. Arredondamento da R22: a parte de quem criou o espaço é arredondada.
 */
export function planShares(plan: PlanInput, parts: Cents = totalParts(plan)): PlanShares {
  validate(plan);
  assertCents(parts, "partes");
  const [creator, partner] = plan.people;
  const incomeC = plan.incomes[creator];
  const incomeP = plan.incomes[partner];
  if (incomeC + incomeP === 0) throw new RangeError("sem renda não há plano");

  let creatorContribution: Cents;
  if (plan.model === "proportional") {
    creatorContribution = mulDivHalfUp(parts, incomeC, incomeC + incomeP);
  } else if (plan.model === "equal") {
    creatorContribution = mulDivHalfUp(parts, 1, 2);
  } else {
    // Mesma sobra: livres iguais. O que se divide é o total das partes (B-R22-15/16):
    // contribuição do criador = (partes + renda dele − renda do parceiro) ÷ 2, arredondada.
    creatorContribution = mulDivHalfUp(parts + incomeC - incomeP, 1, 2);
  }
  const contribution = { [creator]: creatorContribution, [partner]: parts - creatorContribution };
  const free = {
    [creator]: incomeC - contribution[creator],
    [partner]: incomeP - contribution[partner],
  };
  return { contribution, free };
}

/** Outras formas que ativariam o plano, na ordem sugerida (R6, estado 2C da tela inicial). */
function suggestionsFor(plan: PlanInput, onlyOthers: boolean): DivisionModel[] {
  const someoneWithoutIncome = plan.people.some((p) => plan.incomes[p] === 0);
  const order: DivisionModel[] = someoneWithoutIncome
    ? ["equal_leftover", "proportional", "equal"]
    : ["proportional", "equal_leftover", "equal"];
  return order.filter((model) => {
    if (model === plan.model && onlyOthers) return false;
    const { free } = planShares({ ...plan, model });
    return plan.people.every((p) => free[p] >= 0);
  });
}

/** R4 e R6: calcula o plano e diz se ele pode ser ativado. */
export function computePlan(plan: PlanInput): PlanResult {
  validate(plan);
  const income = totalIncome(plan);
  if (income === 0) return { status: "no_income" };
  const parts = totalParts(plan);
  if (parts > income) return { status: "short", missing: parts - income };

  const shares = planShares(plan, parts);
  const negative = plan.people.find((p) => shares.free[p] < 0);
  if (negative !== undefined) {
    return {
      status: "negative_free",
      person: negative,
      ...shares,
      suggestions: suggestionsFor(plan, true),
    };
  }
  // Uma pessoa sem renda: sugere "Mesma sobra" (R6).
  const someoneWithoutIncome = plan.people.some((p) => plan.incomes[p] === 0);
  const suggestions: DivisionModel[] =
    someoneWithoutIncome && plan.model !== "equal_leftover" ? ["equal_leftover"] : [];
  return { status: "ok", ...shares, coupleFree: income - parts, suggestions };
}

/** R5: parte de cada pessoa em um valor que foge do plano (estouro ou compromisso novo). */
export function splitOverrun(plan: PlanInput, amount: Cents): Record<PersonId, Cents> {
  validate(plan);
  const [creator, partner] = plan.people;
  if (plan.model === "proportional") {
    if (totalIncome(plan) === 0) throw new RangeError("sem renda não há plano");
    return splitByWeights(amount, plan.people, [plan.incomes[creator], plan.incomes[partner]]);
  }
  return splitByWeights(amount, plan.people, [1, 1]);
}

export type AutoInstallment = {
  entryId: string;
  label: string;
  index: number;
  count: number;
  amount: Cents;
};
export type PlannedFixed = { base: Cents; total: Cents; autoInstallments: AutoInstallment[] };

/**
 * R14 (decisão 2): Contas fixas do plano no mês = total combinado + parcelas 2..n de compras
 * conjuntas parceladas feitas depois de `plan.activeSince`. A 1ª parcela é estouro no mês dela.
 */
export function plannedFixedForMonth(
  plan: Plan,
  entries: readonly Entry[],
  month: string,
): PlannedFixed {
  assertNonNegativeCents(plan.fixed, "Contas fixas");
  assertMonth(month, "mês pedido");
  assertDate(plan.activeSince, "data de início do plano");
  assertEntryDates(entries);
  const autoInstallments: AutoInstallment[] = entries
    .filter(
      (e) =>
        e.month === month &&
        e.part === "fixed" &&
        e.installment !== undefined &&
        e.installment.index >= 2 &&
        e.purchaseDate > plan.activeSince,
    )
    .map((e) => ({
      entryId: e.id,
      label: e.installment!.label,
      index: e.installment!.index,
      count: e.installment!.count,
      amount: e.amount,
    }))
    .sort((a, b) => (a.entryId < b.entryId ? -1 : a.entryId > b.entryId ? 1 : 0));
  const total = autoInstallments.reduce((acc, item) => acc + item.amount, plan.fixed);
  return { base: plan.fixed, total, autoInstallments };
}
