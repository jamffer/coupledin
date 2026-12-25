/**
 * Funcionalidades opcionais, ligadas por variável de ambiente.
 *
 * VITE_ENABLE_AI="true" liga o "Lançamento Inteligente" (texto livre -> lançamento,
 * via Google Gemini). Também exige GEMINI_API_KEY no servidor. Desligado por padrão.
 */
export const AI_ENABLED = import.meta.env.VITE_ENABLE_AI === "true";
