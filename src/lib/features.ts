/**
 * Funcionalidades opcionais, ligadas por variável de ambiente.
 *
 * VITE_ENABLE_AI="true" liga o "Lançamento Inteligente" (texto livre -> lançamento,
 * via Google Gemini). Também exige GEMINI_API_KEY no servidor. Desligado por padrão.
 */
export const AI_ENABLED = import.meta.env.VITE_ENABLE_AI === "true";

/**
 * VITE_ENABLE_OPEN_FINANCE="true" mostra o cartão "Open Finance" em Configurações.
 * Lido na hora da chamada (não no carregamento do módulo). Desligado por padrão.
 * O servidor tem a própria chave, PLUGGY_ENABLED: sem ela, nenhum token é criado.
 */
export function isOpenFinanceEnabled(): boolean {
  return import.meta.env.VITE_ENABLE_OPEN_FINANCE === "true";
}

/**
 * VITE_ENABLE_COMBINADO="true" liga "O Combinado" (plano do casal e livre de cada um).
 * Desligado por padrão: só ligar depois que as migrações 20261227110000 a 20261227150000
 * estiverem no banco real, com aprovação do fundador.
 */
export const COMBINADO_ENABLED = import.meta.env.VITE_ENABLE_COMBINADO === "true";
