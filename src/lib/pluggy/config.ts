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

/**
 * Uso pessoal (Meu Pluggy): cada pessoa cria o próprio "Acesso à API" em https://meu.pluggy.ai,
 * escolhe as conexões e recebe um Client ID e um Client Secret só dela. A Pluggy diz que é
 * gratuito "para ler os seus próprios dados, para uso pessoal"; ler dados de outra pessoa com
 * a sua credencial exige plano pago. Por isso há uma credencial por pessoa, nunca uma só.
 *
 * Variáveis, para N de 1 a PLUGGY_PERSONAL_MAX (só no servidor):
 *   PLUGGY_PERSONAL_N_USER_ID        id do usuário no Supabase (dono das conexões)
 *   PLUGGY_PERSONAL_N_CLIENT_ID      Client ID do acesso pessoal
 *   PLUGGY_PERSONAL_N_CLIENT_SECRET  Client Secret do acesso pessoal
 *   PLUGGY_PERSONAL_N_ITEM_IDS       itemIds das conexões, separados por vírgula
 */
export const PLUGGY_PERSONAL_MAX = 4;

export type PersonalAccess = {
  userId: string;
  clientId: string;
  clientSecret: string;
  itemIds: string[];
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Lê os acessos pessoais. `problems` traz só NOMES de variáveis, nunca valores. */
export function personalAccessFromEnv(env: PluggyEnv): {
  entries: PersonalAccess[];
  problems: string[];
} {
  const entries: PersonalAccess[] = [];
  const problems: string[] = [];
  const taken = new Set<string>();

  for (let n = 1; n <= PLUGGY_PERSONAL_MAX; n++) {
    const name = (field: string) => `PLUGGY_PERSONAL_${n}_${field}`;
    const userId = clean(env[name("USER_ID")]);
    const clientId = clean(env[name("CLIENT_ID")]);
    const clientSecret = clean(env[name("CLIENT_SECRET")]);
    const rawItems = clean(env[name("ITEM_IDS")]);
    if (!userId && !clientId && !clientSecret && !rawItems) continue;

    if (!userId || !UUID_RE.test(userId)) {
      problems.push(name("USER_ID"));
      continue;
    }
    if (!clientId) {
      problems.push(name("CLIENT_ID"));
      continue;
    }
    if (!clientSecret) {
      problems.push(name("CLIENT_SECRET"));
      continue;
    }
    const itemIds = (rawItems ?? "")
      .split(",")
      .map((id) => id.trim().toLowerCase())
      .filter((id) => UUID_RE.test(id) && !taken.has(id));
    if (itemIds.length === 0) {
      problems.push(name("ITEM_IDS"));
      continue;
    }
    itemIds.forEach((id) => taken.add(id));
    entries.push({ userId: userId.toLowerCase(), clientId, clientSecret, itemIds });
  }
  return { entries, problems };
}
