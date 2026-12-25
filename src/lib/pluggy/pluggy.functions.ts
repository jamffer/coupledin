/**
 * Funções de servidor do Open Finance, chamadas pela tela.
 * O TanStack Start as envia por POST e o middleware exige a sessão do Supabase:
 * o usuário é sempre o da sessão (context.userId), nunca um valor vindo do navegador.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

import { createConnectTokenForUser, PluggyError, registerItemForUser } from "./connect.server";
import { pluggyDeps } from "./deps.server";

function friendly(error: unknown): never {
  if (error instanceof PluggyError) throw new Error(error.message);
  // Erros do banco ou inesperados: mensagem genérica, sem detalhes internos.
  console.error("[pluggy] falha inesperada", error instanceof Error ? error.name : typeof error);
  throw new Error("Não foi possível concluir a conexão agora. Tente de novo em instantes.");
}

export const createPluggyConnectToken = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    try {
      return await createConnectTokenForUser(context.userId, pluggyDeps());
    } catch (error) {
      friendly(error);
    }
  });

const RegisterSchema = z.object({ itemId: z.string().uuid() });

export const registerPluggyItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => RegisterSchema.parse(input))
  .handler(async ({ context, data }) => {
    try {
      return await registerItemForUser(context.userId, data.itemId, pluggyDeps());
    } catch (error) {
      friendly(error);
    }
  });
