import type { Cents, PersonId } from "./money";

/** Proporcional à renda, meio a meio, mesma sobra (R4). */
export type DivisionModel = "proportional" | "equal" | "equal_leftover";

export type Plan = {
  /** [quem criou o espaço, parceiro]. A ordem importa para o arredondamento (R22). */
  people: [PersonId, PersonId];
  incomes: Record<PersonId, Cents>;
  fixed: Cents;
  daily: Cents;
  future: Cents;
  model: DivisionModel;
  /**
   * "YYYY-MM-DD" em que o plano passou a valer. Compras conjuntas parceladas feitas DEPOIS
   * dessa data estão "fora do plano" (R14, decisão 2). Compras do próprio dia contam como
   * já conhecidas no aceite, para nunca contar a mesma parcela duas vezes.
   */
  activeSince: string;
};

/** Onde cada lançamento entra (R7, R10, R12). */
export type Part = "fixed" | "daily" | "personal" | "goal" | "neutral";

export type Entry = {
  /** Para listar no "De onde veio" quais lançamentos formam cada número. */
  id: string;
  /** Positivo = gasto. Estorno é negativo, na mesma parte do gasto original (R11). */
  amount: Cents;
  part: Part;
  /** Obrigatório em "personal": o livre de quem cai (R8). */
  owner?: PersonId;
  /** Quem pagou: só importa para o acerto (R8). */
  payer?: PersonId;
  /** "YYYY-MM": mês em que pesa, já no mês certo (cartão pelo vencimento, R9). */
  month: string;
  /** "YYYY-MM-DD". */
  purchaseDate: string;
  /** Parcela 2 de 10 do "Sofá". */
  installment?: { index: number; count: number; label: string };
};
