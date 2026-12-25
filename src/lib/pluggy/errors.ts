/**
 * Erros do Open Finance (Pluggy) e o diagnóstico que vai para o log do servidor.
 *
 * O diagnóstico diz ONDE e POR QUE falhou (etapa, nome da variável ausente, status HTTP,
 * código do erro do Supabase ou da Pluggy). Nunca leva chaves, tokens, corpo de resposta,
 * mensagens originais (podem conter dados) nem dados pessoais.
 */
import type { PluggyEnv } from "./config";
import { PLUGGY_MESSAGES, type PluggyErrorCode } from "./messages";

/** Etapas do fluxo, como aparecem no log (etapa=...). */
export type PluggyStep =
  | "perfil"
  | "cliente_pluggy"
  | "token"
  | "item"
  | "gravacao"
  | "exclusao"
  | "contas"
  | "investimentos"
  | "lancamentos";

export type PluggyDiagnosis = {
  step?: PluggyStep;
  /** Nome da variável de ambiente ausente. Nunca o valor. */
  variable?: string;
  /** Status HTTP devolvido pelo Supabase ou pela Pluggy. */
  status?: number;
  /** Código do erro (PostgREST/Postgres, Pluggy ou rede), só se tiver formato de código. */
  code?: string;
  /** Tipo do erro (TypeError, RequestError...), para falhas sem código. */
  errorName?: string;
};

/** Erro com mensagem pronta para a tela e diagnóstico seguro para o log. */
export class PluggyError extends Error {
  constructor(
    public readonly code: PluggyErrorCode,
    public readonly diagnosis: PluggyDiagnosis = {},
  ) {
    super(PLUGGY_MESSAGES[code]);
    this.name = "PluggyError";
  }
}

// Só aceita valores com cara de código (PGRST301, 23503, ETIMEDOUT, CLIENT_IP_NOT_ALLOWED).
const CODE = /^[A-Za-z0-9_.-]{1,60}$/;
const NAME = /^[A-Za-z][A-Za-z0-9_]{0,40}$/;

function safeCode(value: unknown): string | undefined {
  return typeof value === "string" && CODE.test(value) ? value : undefined;
}

function safeStatus(value: unknown): number | undefined {
  return typeof value === "number" && Number.isInteger(value) && value >= 100 && value <= 599
    ? value
    : undefined;
}

function safeName(error: unknown): string | undefined {
  return error instanceof Error && NAME.test(error.name) ? error.name : undefined;
}

function field(value: unknown, key: string): unknown {
  return value && typeof value === "object" ? (value as Record<string, unknown>)[key] : undefined;
}

function compact(diagnosis: PluggyDiagnosis): PluggyDiagnosis {
  return Object.fromEntries(
    Object.entries(diagnosis).filter(([, v]) => v !== undefined),
  ) as PluggyDiagnosis;
}

const blank = (value: string | undefined) => !value?.trim();

/** Qual variável do banco falta no servidor (só o nome), ou undefined se nenhuma. */
export function missingDbVariable(env: PluggyEnv): string | undefined {
  if (blank(env.SUPABASE_URL)) return "SUPABASE_URL";
  if (blank(env.SUPABASE_SERVICE_ROLE_KEY)) return "SUPABASE_SERVICE_ROLE_KEY";
  return undefined;
}

// 401/403, JWT inválido (PGRST301/302) ou "permission denied" (42501): a chave não é a de serviço.
const DB_KEY_CODES = new Set(["PGRST301", "PGRST302", "42501"]);

/** Traduz o { error, status } de uma consulta do supabase-js. A mensagem original não sai daqui. */
export function supabaseFailure(error: unknown, status: number | undefined): PluggyError {
  const code = safeCode(field(error, "code"));
  const httpStatus = safeStatus(status);
  const message = String(field(error, "message") ?? "");
  const keyProblem =
    httpStatus === 401 ||
    httpStatus === 403 ||
    (code !== undefined && DB_KEY_CODES.has(code)) ||
    /invalid api key|jwt/i.test(message);
  return new PluggyError(keyProblem ? "db_key_invalid" : "db_error", compact({ status: httpStatus, code }));
}

/**
 * Traduz uma falha do pluggy-sdk. Ele rejeita com o corpo da resposta da API
 * ({ code: 401, codeDescription: "..." }) ou com um erro de rede (code: "ETIMEDOUT").
 */
export function pluggyFailure(error: unknown): PluggyError {
  if (error instanceof PluggyError) return error;
  const rawCode = field(error, "code");
  const status =
    safeStatus(rawCode) ?? safeStatus(field(error, "statusCode")) ?? safeStatus(field(error, "status"));
  const code = safeCode(field(error, "codeDescription")) ?? safeCode(rawCode);
  const diagnosis = compact({ status, code, errorName: safeName(error) });
  return new PluggyError(status === 401 || status === 403 ? "pluggy_auth" : "upstream", diagnosis);
}

/** Erro sem tradução conhecida: guarda só o tipo. */
export function unexpectedFailure(error: unknown): PluggyError {
  return new PluggyError("unexpected", compact({ errorName: safeName(error) }));
}

/** Põe a etapa no erro (sem trocar uma etapa que já veio marcada). */
export function atStep(step: PluggyStep, error: unknown): PluggyError {
  const base = error instanceof PluggyError ? error : unexpectedFailure(error);
  if (base.diagnosis.step) return base;
  return new PluggyError(base.code, { step, ...base.diagnosis });
}

/** Linha do log: etapa=... motivo=... status=... codigo=... variavel=... erro=... */
export function describePluggyFailure(error: unknown): string {
  const e = error instanceof PluggyError ? error : unexpectedFailure(error);
  const d = e.diagnosis;
  return [
    `etapa=${d.step ?? "desconhecida"}`,
    `motivo=${e.code}`,
    d.status !== undefined ? `status=${d.status}` : "",
    d.code ? `codigo=${d.code}` : "",
    d.variable ? `variavel=${d.variable}` : "",
    d.errorName && d.errorName !== "PluggyError" ? `erro=${d.errorName}` : "",
  ]
    .filter(Boolean)
    .join(" ");
}

// Situações do próprio usuário: aviso, não erro do servidor.
const USER_CODES = new Set<PluggyErrorCode>(["disabled", "no_couple", "not_owner", "invalid_item"]);

type Log = Pick<Console, "error" | "warn">;

/**
 * Registra a causa no log e devolve o erro que vai para a tela:
 * sempre uma das mensagens de PLUGGY_MESSAGES, que a tela reconhece e mostra.
 */
export function toClientError(error: unknown, log: Log = console): Error {
  const e = error instanceof PluggyError ? error : unexpectedFailure(error);
  const line = `[pluggy] falha ao conectar: ${describePluggyFailure(e)}`;
  if (USER_CODES.has(e.code)) log.warn(line);
  else log.error(line);
  return new Error(e.message);
}
