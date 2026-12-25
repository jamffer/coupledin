/**
 * Webhook da Pluggy (POST /api/pluggy/webhook).
 *
 * 1. Autentica quem chama: assinatura X-Pluggy-Signature (HMAC-SHA256 do corpo cru, até 5 min)
 *    ou, se o app não usa assinatura, um cabeçalho secreto cadastrado no painel da Pluggy.
 *    Sem nenhum segredo configurado, recusa tudo (503).
 * 2. Responde 200 na hora (a Pluggy espera 2XX em até 10 s) e processa depois, via `schedule`.
 * 3. Não registra o corpo no log: só o tipo do evento e o motivo de uma recusa.
 */
import { createHash, timingSafeEqual } from "node:crypto";
import { verifyWebhookSignature, WEBHOOK_SIGNATURE_HEADER } from "pluggy-sdk";
import { z } from "zod";

import { PLUGGY_ITEM_EVENTS, type PluggyItemEvent } from "./types";

/** Nome do cabeçalho secreto, se o fundador optar por ele no painel da Pluggy. */
export const PLUGGY_WEBHOOK_HEADER = "x-coupledin-webhook-secret";

const MAX_BODY_BYTES = 64 * 1024;

export type WebhookDeps = {
  signingSecrets: string[];
  headerSecret: string | undefined;
  /** Mantém o processamento vivo depois da resposta (waitUntil da Vercel). */
  schedule: (task: Promise<unknown>) => void;
  process: (event: PluggyItemEvent) => Promise<void>;
  now?: () => Date;
};

const json = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

const digest = (value: string) => createHash("sha256").update(value, "utf8").digest();

function sameSecret(received: string | null, expected: string): boolean {
  if (!received) return false;
  // Compara resumos de mesmo tamanho, em tempo constante.
  return timingSafeEqual(digest(received), digest(expected));
}

const ItemEventSchema = z.object({
  event: z.enum(PLUGGY_ITEM_EVENTS),
  itemId: z.string().min(1).max(100),
});

const AnyEventSchema = z.object({ event: z.string().min(1).max(100) });

export async function handlePluggyWebhook(request: Request, deps: WebhookDeps): Promise<Response> {
  if (request.method !== "POST") return json(405, { error: "method_not_allowed" });

  const { signingSecrets, headerSecret } = deps;
  if (signingSecrets.length === 0 && !headerSecret) {
    console.error("[pluggy] webhook recusado: nenhum segredo configurado");
    // 503: a Pluggy tenta de novo mais tarde, quando o segredo estiver configurado.
    return json(503, { error: "not_configured" });
  }

  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > MAX_BODY_BYTES) return json(413, { error: "too_large" });
  const raw = await request.text();
  if (new TextEncoder().encode(raw).byteLength > MAX_BODY_BYTES) {
    return json(413, { error: "too_large" });
  }

  const authorized =
    signingSecrets.length > 0
      ? verifyWebhookSignature({
          payload: raw,
          header: request.headers.get(WEBHOOK_SIGNATURE_HEADER),
          secrets: signingSecrets,
          now: deps.now?.(),
        })
      : sameSecret(request.headers.get(PLUGGY_WEBHOOK_HEADER), headerSecret!);
  if (!authorized) {
    console.warn("[pluggy] webhook recusado: autenticação inválida");
    return json(401, { error: "unauthorized" });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    return json(400, { error: "invalid_json" });
  }

  const any = AnyEventSchema.safeParse(payload);
  if (!any.success) return json(400, { error: "invalid_payload" });
  if (!(PLUGGY_ITEM_EVENTS as readonly string[]).includes(any.data.event)) {
    return json(200, { received: true, ignored: true });
  }

  const parsed = ItemEventSchema.safeParse(payload);
  if (!parsed.success) return json(400, { error: "invalid_payload" });
  const event: PluggyItemEvent = { event: parsed.data.event, itemId: parsed.data.itemId };

  const task = Promise.resolve()
    .then(() => deps.process(event))
    .catch((error: unknown) => {
      const code =
        error && typeof error === "object" && "code" in error ? String(error.code) : "unexpected";
      console.error(`[pluggy] falha ao processar ${event.event}: ${code}`);
    });
  deps.schedule(task);

  return json(200, { received: true });
}
