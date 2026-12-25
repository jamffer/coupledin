/**
 * Funções de servidor do Open Finance, chamadas pela tela.
 * O TanStack Start as envia por POST e o middleware exige a sessão do Supabase:
 * o usuário é sempre o da sessão (context.userId), nunca um valor vindo do navegador.
 *
 * Em falha, o log da Vercel recebe "[pluggy] falha ao conectar: etapa=... motivo=..."
 * (sem segredos nem dados pessoais) e a tela recebe a causa em português.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

import {
  createConnectTokenForUser,
  refreshCoupleData,
  registerItemForUser,
} from "./connect.server";
import { pluggyDeps } from "./deps.server";
import { toClientError } from "./errors";

export const createPluggyConnectToken = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    try {
      return await createConnectTokenForUser(context.userId, pluggyDeps());
    } catch (error) {
      throw toClientError(error);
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
      throw toClientError(error);
    }
  });

/** Botão "Atualizar": relê na Pluggy contas, saldos e investimentos das conexões do casal. */
export const refreshPluggyData = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    try {
      return await refreshCoupleData(context.userId, pluggyDeps());
    } catch (error) {
      throw toClientError(error);
    }
  });
