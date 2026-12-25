// "Do casal ou seu?" no lançamento (R7, R8). Converte a escolha da tela nas colunas de
// transactions. `division` continua preenchida para as telas antigas (acerto e relatórios).
import type { DivisionModel } from "./types";

export type CouplePart = "fixed" | "daily";
/** Escolha que a tela grava. `neutral` = não é gasto (D1): fatura, Pix para o par, investimento. */
export type EntryChoice =
  | { scope: "couple"; part: CouplePart }
  | { scope: "personal"; owner: string }
  | { scope: "neutral" };
/** Escolha já gravada. `goal` vem do aporte em meta e a tela só mantém (D6). */
export type SavedChoice = EntryChoice | { scope: "goal" };

/** R7: conta fixa se recorrente ou parcelado; senão Dia a dia. */
export function defaultCouplePart(input: { isRecurring: boolean; isInstallment: boolean }): CouplePart {
  return input.isRecurring || input.isInstallment ? "fixed" : "daily";
}

/**
 * Colunas a gravar. Gasto do casal recebe a divisão antiga que corresponde à forma do plano:
 * proporcional → "Proporcional"; meio a meio e mesma sobra → "Conjunta 50/50" (R5: o que foge
 * do plano é meio a meio nessas duas). Sem plano, "Conjunta 50/50", o padrão de hoje.
 */
export function choiceToColumns(
  choice: EntryChoice,
  planModel: DivisionModel | null | undefined,
): { part: "fixed" | "daily" | "personal" | "neutral"; owner_id: string | null; division: string } {
  if (choice.scope === "personal") {
    return { part: "personal", owner_id: choice.owner, division: "Individual" };
  }
  if (choice.scope === "neutral") {
    // "Individual": nas telas antigas não vira dívida entre os dois.
    return { part: "neutral", owner_id: null, division: "Individual" };
  }
  return {
    part: choice.part,
    owner_id: null,
    division: planModel === "proportional" ? "Proporcional" : "Conjunta 50/50",
  };
}

/** Escolha já gravada; nula quando a tela precisa perguntar de novo. */
export function choiceFromRow(row: { part: string | null; owner_id: string | null }): SavedChoice | null {
  if (row.part === "fixed" || row.part === "daily") return { scope: "couple", part: row.part };
  if (row.part === "personal" && row.owner_id) return { scope: "personal", owner: row.owner_id };
  if (row.part === "neutral") return { scope: "neutral" };
  if (row.part === "goal") return { scope: "goal" };
  return null;
}
