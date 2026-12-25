/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_PROJECT_ID: string;
  readonly VITE_SUPABASE_PUBLISHABLE_KEY: string;
  readonly VITE_SUPABASE_URL: string;
  readonly VITE_BRAPI_TOKEN: string;
  /** "true" liga o Lançamento Inteligente com IA (exige GEMINI_API_KEY no servidor). */
  readonly VITE_ENABLE_AI?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
