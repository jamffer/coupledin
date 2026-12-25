import { createFileRoute } from "@tanstack/react-router";
import { waitUntil } from "@vercel/functions";

import { webhookSecretsFromEnv } from "@/lib/pluggy/config";
import { processPluggyEvent } from "@/lib/pluggy/connect.server";
import { pluggyDeps } from "@/lib/pluggy/deps.server";
import { handlePluggyWebhook } from "@/lib/pluggy/webhook.server";

// Webhook da Pluggy. URL a cadastrar no painel: https://<domínio>/api/pluggy/webhook
// (PLUGGY_WEBHOOK_PATH em src/lib/pluggy/config.ts). Só POST.
export const Route = createFileRoute("/api/pluggy/webhook")({
  server: {
    handlers: {
      // Sem isto, um GET devolveria a página do app.
      GET: () => new Response(null, { status: 405, headers: { allow: "POST" } }),
      POST: ({ request }) => {
        const { signingSecrets, headerSecret } = webhookSecretsFromEnv(process.env);
        return handlePluggyWebhook(request, {
          signingSecrets,
          headerSecret,
          // Na Vercel, mantém a função viva até o processamento acabar, depois da resposta.
          schedule: (task) => waitUntil(task),
          process: (event) => processPluggyEvent(event, pluggyDeps()),
        });
      },
    },
  },
});
