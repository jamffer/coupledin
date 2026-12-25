import { Link } from "@tanstack/react-router";

import { MODEL_LABEL } from "@/components/combinado/model-label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useCouplePlan } from "@/hooks/use-couple-plan";
import { COMBINADO_ENABLED } from "@/lib/features";

/** Configurações → /combinado (plano, Task 4): mostra o plano ativo. Some com a chave desligada. */
export function CombinadoSettingsLink() {
  const { plan, isLoading, proposal } = useCouplePlan();
  if (!COMBINADO_ENABLED) return null;
  const pending = !!proposal && proposal.kind !== "none";
  return (
    <Card className="apple-card overflow-hidden border-primary/20">
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          Nosso combinado
          {pending && (
            // Cores âmbar provisórias até os tokens de aviso da Task 1b.
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
              Proposta pendente
            </span>
          )}
        </CardTitle>
        <CardDescription>
          Rendas, contas fixas, dia a dia, futuro e a forma de dividir ficam juntos numa tela só.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading ? (
          <div aria-busy="true" className="h-5 w-48 animate-pulse rounded bg-muted" />
        ) : (
          <p className="text-sm font-medium">
            {plan
              ? `Combinado de agora: ${MODEL_LABEL[plan.model as keyof typeof MODEL_LABEL] ?? plan.model}`
              : "Vocês ainda não montaram o combinado."}
          </p>
        )}
        <Link
          to="/combinado"
          className="inline-flex min-h-11 items-center rounded-xl bg-primary px-5 py-2.5 font-bold text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          {plan ? "Ajustar o combinado" : "Montar nosso combinado"}
        </Link>
      </CardContent>
    </Card>
  );
}
