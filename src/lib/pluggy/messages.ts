/**
 * Mensagens de erro da integração Pluggy, prontas para a tela.
 * Ficam fora de connect.server.ts para a tela saber quais pode mostrar (não são segredo).
 */
export type PluggyErrorCode =
  | "disabled"
  | "not_configured"
  | "no_couple"
  | "not_owner"
  | "invalid_item"
  | "upstream";

export const PLUGGY_MESSAGES: Record<PluggyErrorCode, string> = {
  disabled: "Open Finance ainda não está disponível.",
  not_configured: "Open Finance não está configurado no servidor.",
  no_couple: "Crie ou entre no espaço do casal antes de conectar um banco.",
  not_owner: "Esta conexão não pertence a você.",
  invalid_item: "Conexão inválida.",
  upstream: "Não foi possível falar com a Pluggy agora. Tente de novo em instantes.",
};

const KNOWN = new Set<string>(Object.values(PLUGGY_MESSAGES));

/**
 * Traduz o erro de uma chamada ao servidor para português.
 * Só passa adiante as mensagens do próprio servidor; sessão expirada e falta de internet
 * (que chegam em inglês, antes do servidor responder) viram texto em português.
 */
export function pluggyErrorMessage(error: unknown, fallback: string): string {
  const message = error instanceof Error ? error.message : "";
  if (KNOWN.has(message)) return message;
  if (/unauthorized/i.test(message)) return "Sua sessão expirou. Entre novamente.";
  if (/failed to fetch|networkerror|network request failed|load failed/i.test(message)) {
    return "Sem conexão no momento. Tente de novo.";
  }
  return fallback;
}
