// Erros do banco do Combinado em português (revisão do QA, item 4).
// As funções SQL devolvem códigos curtos em inglês; a tela nunca mostra esses códigos.
import { NOTHING_CHANGED } from "../db-result";

const MESSAGES = {
  "not authenticated": "Sua sessão expirou. Entre de novo para continuar.",
  "couple needs two members": "O combinado precisa dos dois no espaço. Convide seu par primeiro.",
  "invalid start month": "O mês de início já passou. Escolha este mês ou um mês seguinte.",
  "invalid model": "Escolha uma das formas de divisão.",
  "invalid amount": "Confira os valores: use números sem negativos.",
  "invalid incomes": "Confira as rendas de vocês dois.",
  "plan needs income": "Informe a renda de pelo menos um de vocês.",
  "plan exceeds income": "O combinado passa da renda de vocês. Diminua alguma parte.",
  "plan leaves negative free":
    "Com essa divisão, um de vocês fica com livre negativo. Tente “Mesma sobra” ou diminua alguma parte.",
  "plan not found": "Essa proposta não está mais pendente. Atualize a tela.",
  "cannot accept own proposal": "Quem propôs não pode aceitar. Seu par precisa aceitar.",
  "owner must belong to the couple": "O gasto pessoal precisa ser de um de vocês dois.",
  "personal needs owner": "Diga de quem é esse gasto pessoal.",
} as const;

export type CombinadoErrorCode = keyof typeof MESSAGES;
export const COMBINADO_ERROR_CODES = Object.keys(MESSAGES) as CombinadoErrorCode[];

const FALLBACK = "Não foi possível salvar agora. Tente novamente.";

/** Texto em português para qualquer erro vindo do Supabase ou do app. */
export function translateCombinadoError(error: unknown): string {
  if (!error || typeof error !== "object") return FALLBACK;
  const { message, code } = error as { message?: unknown; code?: unknown };
  const text = typeof message === "string" ? message.trim() : "";
  if (text in MESSAGES) return MESSAGES[text as CombinadoErrorCode];
  // Já em português: a RLS barrou a mudança sem erro (requireRows).
  if (text === NOTHING_CHANGED) return NOTHING_CHANGED;
  if (code === "23514") return "Algum valor não foi aceito. Confira e tente de novo.";
  if (code === "42501") return "Você não tem permissão para fazer isso.";
  return FALLBACK;
}
