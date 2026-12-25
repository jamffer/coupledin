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

/** Resultado do botão "Atualizar" como a tela recebe (ver refreshCoupleData). */
export type RefreshSummary = {
  updated: number;
  skipped: boolean;
  notUpdated?: { bank: string; reason: string }[];
};

const NOT_UPDATED_TEXT: Record<string, (bank: string) => string> = {
  login: (bank) => `${bank} precisa de um novo login: renove a conexão e toque em Atualizar.`,
  atualizando: (bank) => `${bank} ainda está buscando os dados. Tente de novo em alguns minutos.`,
  falha: (bank) => `${bank} não respondeu agora. Tente de novo em instantes.`,
  lancamentos: (bank) =>
    `${bank}: saldos atualizados, mas os lançamentos não vieram. Tente de novo em instantes.`,
};

/**
 * Texto do aviso depois do "Atualizar". Só diz "atualizado" quando todas as conexões foram
 * lidas; senão, diz qual banco ficou de fora e o que fazer.
 */
export function refreshMessage(result: RefreshSummary): { ok: boolean; text: string } {
  if (result.skipped) return { ok: true, text: "Os dados já estão atualizados." };
  const missing = result.notUpdated ?? [];
  if (missing.length === 0) return { ok: true, text: "Dados do banco atualizados." };
  const details = missing
    .map(({ bank, reason }) => (NOT_UPDATED_TEXT[reason] ?? NOT_UPDATED_TEXT.falha)(bank))
    .join(" ");
  return { ok: false, text: result.updated > 0 ? `Atualizado só em parte. ${details}` : details };
}
