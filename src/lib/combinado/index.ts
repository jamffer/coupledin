// API pública do cálculo do Combinado (docs/regras-do-combinado.md).
// Módulo puro: sem tela, sem banco e sem data atual. Todo dinheiro em centavos inteiros (R22).
export type { Cents, PersonId } from "./money";
export { splitByWeights, splitInstallments, toCents } from "./money";

export type { DivisionModel, Entry, Part, Plan } from "./types";

export type { AutoInstallment, PlanInput, PlanResult, PlanShares, PlannedFixed } from "./plan";
export { computePlan, plannedFixedForMonth, planShares, splitOverrun } from "./plan";

export { addMonths, dueMonthFromBillingDate, invoiceMonth } from "./invoice-month";

export type { Bucket, Classification, Movement, MonthSummary } from "./classify";
export { classifyMovement, summarizeMonth } from "./classify";

export type {
  CloseMonthInput,
  CloseMonthResult,
  FreeNowInput,
  FreeNowResult,
  PersonFree,
  SettlementTransfer,
  Transfer,
} from "./month";
export { closeMonth, computeFreeNow, settlementTransfers } from "./month";

export type { SanitizedEntries } from "./sanitize";
export { sanitizeEntries } from "./sanitize";
export { monthInSaoPaulo } from "./clock";
export type { ProposalAction, ProposalRow, ProposalView } from "./proposal";
export { describeProposal, firstPerson, planFromRow, resendProposalArgs } from "./proposal";
export type { CouplePart, EntryChoice, SavedChoice } from "./entry-choice";
export { choiceFromRow, choiceToColumns, defaultCouplePart } from "./entry-choice";
export type { CardRow, ContributionRow, TransactionRow } from "./from-rows";
export { contributionsByPerson, transactionsToEntries } from "./from-rows";
export type { CombinadoErrorCode } from "./errors";
export { COMBINADO_ERROR_CODES, translateCombinadoError } from "./errors";
