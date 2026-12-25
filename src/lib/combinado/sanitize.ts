import { assertPair, type PersonId } from "./money";
import type { Entry } from "./types";

export type SanitizedEntries = {
  /** Prontos para computeFreeNow. */
  entries: Entry[];
  /** Ids que vão para "Revisar": gasto pessoal sem dono do casal atual. */
  review: string[];
};

/**
 * Limpa o que vem do banco antes do cálculo (revisão do QA, item 1): um gasto pessoal
 * sem dono, ou de alguém que saiu do casal, não pode derrubar a tela inicial.
 * Pagador de fora do casal vira desconhecido (o gasto continua contando).
 */
export function sanitizeEntries(
  entries: readonly Entry[],
  people: readonly [PersonId, PersonId],
): SanitizedEntries {
  assertPair(people);
  const isMember = (p: PersonId | undefined) => p !== undefined && people.includes(p);
  const kept: Entry[] = [];
  const review: string[] = [];
  for (const e of entries) {
    if (e.part === "personal" && !isMember(e.owner)) {
      review.push(e.id);
      continue;
    }
    const copy: Entry = { ...e };
    if (copy.payer !== undefined && !isMember(copy.payer)) copy.payer = undefined;
    kept.push(copy);
  }
  return { entries: kept, review };
}
