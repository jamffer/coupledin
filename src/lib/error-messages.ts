/**
 * Mensagem de erro para mostrar ao casal, sempre em português.
 * Traduz os erros conhecidos do Supabase, do Postgres e da rede; mantém as mensagens
 * que o próprio app já escreveu em português; e usa `fallback` para qualquer outro
 * texto cru (que costuma vir em inglês e com detalhes técnicos).
 */

type Rule = [RegExp, string | ((match: RegExpMatchArray) => string)];

const TOO_MANY = "Muitas tentativas seguidas. Espere alguns minutos e tente de novo.";

const RULES: Rule[] = [
  [/invalid login credentials/i, "E-mail ou senha incorretos."],
  [/user already registered|already been registered|email address already exists/i, "Já existe uma conta com este e-mail."],
  [/email not confirmed/i, "Confirme seu e-mail antes de entrar. O link está na sua caixa de entrada."],
  [/password should be at least (\d+)/i, (m) => `A senha precisa ter pelo menos ${m[1]} caracteres.`],
  [/rate limit|too many requests|only request this after/i, TOO_MANY],
  [/unable to validate email address|invalid email|email address .* is invalid/i, "E-mail inválido."],
  [/signups? (are )?not allowed|signup is disabled/i, "Novos cadastros estão desativados no momento."],
  [/jwt expired|invalid jwt|refresh token|session (not found|expired|missing)/i, "Sua sessão expirou. Entre de novo."],
  [/row-level security|permission denied|insufficient_privilege|unauthorized/i, "Você não tem permissão para fazer isso."],
  [/duplicate key|already exists/i, "Esse item já existe."],
  [/exceeded the maximum allowed size|payload too large|entity too large/i, "O arquivo é grande demais."],
  [/failed to fetch|networkerror|network request failed|load failed|fetch failed/i, "Sem conexão com o servidor. Verifique sua internet e tente de novo."],
];

const TIMEOUT = "A operação demorou demais. Verifique sua internet e tente de novo.";

// Palavras comuns nas mensagens que o app escreve em português.
const PORTUGUESE =
  /(?<!\p{L})(não|você|nada|tente|está|já|foi|arquivo|espaço|falha|erro|consegui|aguarde|encontrad[oa]|inválid[oa]|permissão)(?!\p{L})/iu;

function messageOf(error: unknown): { message: string; name: string } {
  if (!error) return { message: "", name: "" };
  if (typeof error === "string") return { message: error, name: "" };
  if (typeof error === "object") {
    const e = error as { message?: unknown; name?: unknown };
    return {
      message: typeof e.message === "string" ? e.message : "",
      name: typeof e.name === "string" ? e.name : "",
    };
  }
  return { message: String(error), name: "" };
}

export function toPtBrErrorMessage(error: unknown, fallback: string): string {
  const { message, name } = messageOf(error);
  if (name === "AbortError" || /timed? ?out|aborted/i.test(message)) return TIMEOUT;
  if (!message) return fallback;

  for (const [pattern, text] of RULES) {
    const match = message.match(pattern);
    if (match) return typeof text === "string" ? text : text(match);
  }

  return PORTUGUESE.test(message) ? message : fallback;
}
