/**
 * Mensagens de erro da integração Pluggy, prontas para a tela.
 * Ficam fora de connect.server.ts para a tela saber quais pode mostrar (não são segredo).
 * Dizem a causa em termos gerais; no máximo o NOME de uma variável, nunca valores.
 */
export type PluggyErrorCode =
  | "disabled"
  | "not_configured"
  | "no_couple"
  | "not_owner"
  | "invalid_item"
  | "upstream"
  | "pluggy_auth"
  | "db_url_missing"
  | "db_key_missing"
  | "db_key_invalid"
  | "db_error"
  | "unexpected";

export const PLUGGY_MESSAGES: Record<PluggyErrorCode, string> = {
  disabled: "Open Finance ainda não está disponível.",
  not_configured:
    "Open Finance não está configurado no servidor (PLUGGY_CLIENT_ID e PLUGGY_CLIENT_SECRET).",
  no_couple: "Crie ou entre no espaço do casal antes de conectar um banco.",
  not_owner: "Esta conexão não pertence a você.",
  invalid_item: "Conexão inválida.",
  upstream: "Não foi possível falar com a Pluggy agora. Tente de novo em instantes.",
  pluggy_auth:
    "A Pluggy recusou as credenciais do servidor (PLUGGY_CLIENT_ID e PLUGGY_CLIENT_SECRET).",
  db_url_missing: "O servidor está sem o endereço do banco (SUPABASE_URL).",
  db_key_missing: "O servidor está sem a chave do banco (SUPABASE_SERVICE_ROLE_KEY).",
  db_key_invalid: "A chave do banco no servidor é inválida (SUPABASE_SERVICE_ROLE_KEY).",
  db_error: "O banco recusou a operação no servidor. Tente de novo em instantes.",
  unexpected: "Não foi possível concluir a conexão agora. Tente de novo em instantes.",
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
