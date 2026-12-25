// Proposta pendente do combinado (R2): quem propôs espera, o parceiro aceita ou recusa.
// Proposta de um mês que já passou não pode ser aceita (o banco recusa com
// "invalid start month"); os dois podem reenviá-la para o mês atual ou dispensá-la.
import { dateInSaoPaulo } from "./clock";
import { assertMonth } from "./invoice-month";
import type { PersonId } from "./money";
import type { Plan } from "./types";

export type ProposalRow = {
  id: string;
  /** "YYYY-MM-DD", sempre dia 1. */
  starts_month: string;
  status: "proposed" | "active" | "superseded" | "rejected";
  proposed_by: string | null;
  model: "proportional" | "equal" | "equal_leftover";
  fixed_cents: number;
  daily_cents: number;
  future_cents: number;
  incomes: Record<string, number>;
  /** Instante do aceite (timestamptz); nulo enquanto a proposta não foi aceita. */
  accepted_at?: string | null;
};

export type ProposalAction = "accept" | "reject" | "cancel" | "resend" | "dismiss";

export type ProposalView =
  | { kind: "none" }
  | {
      kind: "waiting_partner" | "needs_answer" | "expired";
      plan: ProposalRow;
      /** "YYYY-MM" */
      startsMonth: string;
      actions: ProposalAction[];
    };

function rowMonth(plan: ProposalRow): string {
  const month = plan.starts_month.slice(0, 7);
  assertMonth(month, "mês de início da proposta");
  if (plan.starts_month !== `${month}-01`) {
    throw new RangeError(`mês de início da proposta inválido: ${plan.starts_month}`);
  }
  return month;
}

/** O que a tela mostra para a proposta pendente, vista por `me` no mês atual de Brasília. */
export function describeProposal(
  proposal: ProposalRow | null,
  me: string,
  currentMonth: string,
): ProposalView {
  assertMonth(currentMonth, "mês atual");
  if (!proposal || proposal.status !== "proposed") return { kind: "none" };
  const startsMonth = rowMonth(proposal);
  if (startsMonth < currentMonth) {
    return { kind: "expired", plan: proposal, startsMonth, actions: ["resend", "dismiss"] };
  }
  if (proposal.proposed_by === me) {
    return { kind: "waiting_partner", plan: proposal, startsMonth, actions: ["cancel"] };
  }
  return { kind: "needs_answer", plan: proposal, startsMonth, actions: ["accept", "reject"] };
}

/**
 * Linha de couple_plans → Plan do módulo. `creatorId` é couples.created_by: quem criou recebe
 * o centavo do arredondamento (R22), como em couple_plan_free no banco. Sem ele (ou se não
 * estiver nas rendas), a ordem é pelo id, igual para os dois parceiros.
 * `activeSince` padrão: o dia do aceite em Brasília (R14: compras até o aceite já entraram no
 * valor combinado); sem aceite registrado, o dia 1 do mês de início.
 */
export function planFromRow(
  plan: ProposalRow,
  creatorId: string | null | undefined,
  activeSince?: string,
): Plan {
  const month = rowMonth(plan);
  const ids = Object.keys(plan.incomes ?? {}).sort();
  if (ids.length !== 2) throw new RangeError("o plano precisa das rendas das duas pessoas");
  const people: [PersonId, PersonId] =
    creatorId && ids.includes(creatorId)
      ? [creatorId, ids.find((id) => id !== creatorId)!]
      : [ids[0], ids[1]];
  return {
    people,
    incomes: { [people[0]]: plan.incomes[people[0]], [people[1]]: plan.incomes[people[1]] },
    fixed: plan.fixed_cents,
    daily: plan.daily_cents,
    future: plan.future_cents,
    model: plan.model,
    activeSince:
      activeSince ??
      (plan.accepted_at ? dateInSaoPaulo(new Date(plan.accepted_at)) : `${month}-01`),
  };
}

/**
 * Quem fica com o centavo do arredondamento (R22): o criador do espaço, se ainda é membro;
 * senão o perfil mais antigo e, no empate, o menor id. É o desempate de propose_couple_plan
 * (ORDER BY p.created_at, p.id), para tela e banco darem o mesmo número.
 */
export function firstPerson(
  creatorId: string | null | undefined,
  members: readonly { id: string; created_at: string }[],
): string | null {
  if (creatorId && members.some((m) => m.id === creatorId)) return creatorId;
  const sorted = [...members].sort(
    (x, y) => Date.parse(x.created_at) - Date.parse(y.created_at) || (x.id < y.id ? -1 : x.id > y.id ? 1 : 0),
  );
  return sorted[0]?.id ?? null;
}

/** Argumentos de propose_couple_plan para reenviar a proposta valendo a partir do mês atual. */
export function resendProposalArgs(plan: ProposalRow, currentMonth: string) {
  assertMonth(currentMonth, "mês atual");
  return {
    p_starts_month: `${currentMonth}-01`,
    p_model: plan.model,
    p_fixed_cents: plan.fixed_cents,
    p_daily_cents: plan.daily_cents,
    p_future_cents: plan.future_cents,
    p_incomes: { ...plan.incomes },
  };
}
