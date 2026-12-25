// "Do casal ou seu?" no lançamento (R7, R8). Converte a escolha da tela nas colunas de
// transactions. `division` continua preenchida para as telas antigas (acerto e relatórios).
import type { DivisionModel } from "./types";

export type CouplePart = "fixed" | "daily";
export type EntryChoice = { scope: "couple"; part: CouplePart } | { scope: "personal"; owner: string };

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
): { part: "fixed" | "daily" | "personal"; owner_id: string | null; division: string } {
  if (choice.scope === "personal") {
    return { part: "personal", owner_id: choice.owner, division: "Individual" };
  }
  return {
    part: choice.part,
    owner_id: null,
    division: planModel === "proportional" ? "Proporcional" : "Conjunta 50/50",
  };
}

/** Escolha já gravada; nula quando a tela precisa perguntar de novo. */
export function choiceFromRow(row: { part: string | null; owner_id: string | null }): EntryChoice | null {
  if (row.part === "fixed" || row.part === "daily") return { scope: "couple", part: row.part };
  if (row.part === "personal" && row.owner_id) return { scope: "personal", owner: row.owner_id };
  return null;
}
