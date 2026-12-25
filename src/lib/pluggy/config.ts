/**
 * Configuração do Open Finance (Pluggy). Funções puras: recebem as variáveis de ambiente
 * como argumento e nunca guardam valores. Os segredos são lidos só no servidor.
 */

export type PluggyEnv = Record<string, string | undefined>;

/** Caminho do webhook. URL completa: https://<domínio do app>/api/pluggy/webhook */
export const PLUGGY_WEBHOOK_PATH = "/api/pluggy/webhook";

/** Chave do servidor: sem PLUGGY_ENABLED="true" ninguém cria conexões nem gasta com a Pluggy. */
export function isPluggyEnabled(env: PluggyEnv): boolean {
  return env.PLUGGY_ENABLED === "true";
}

/**
 * Mostrar o "Pluggy Bank" (banco de teste) no widget?
 * PLUGGY_INCLUDE_SANDBOX="true"/"false" manda. Sem ela: ligado fora da produção.
 */
export function resolveIncludeSandbox(env: PluggyEnv): boolean {
  if (env.PLUGGY_INCLUDE_SANDBOX === "true") return true;
  if (env.PLUGGY_INCLUDE_SANDBOX === "false") return false;
  if (env.VERCEL_ENV) return env.VERCEL_ENV !== "production";
  return env.NODE_ENV !== "production";
}

const clean = (value: string | undefined) => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
};

/**
 * Segredos do webhook.
 * - PLUGGY_WEBHOOK_SIGNING_SECRET (whsec_...): assinatura X-Pluggy-Signature. Preferido.
 *   PLUGGY_WEBHOOK_SIGNING_SECRET_OLD: a anterior, só durante a troca.
 * - PLUGGY_WEBHOOK_HEADER_SECRET: alternativa, um cabeçalho fixo cadastrado no painel.
 */
export function webhookSecretsFromEnv(env: PluggyEnv): {
  signingSecrets: string[];
  headerSecret: string | undefined;
} {
  const signingSecrets = [
    clean(env.PLUGGY_WEBHOOK_SIGNING_SECRET),
    clean(env.PLUGGY_WEBHOOK_SIGNING_SECRET_OLD),
  ].filter((s): s is string => Boolean(s));
  return { signingSecrets, headerSecret: clean(env.PLUGGY_WEBHOOK_HEADER_SECRET) };
}
