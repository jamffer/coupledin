import { Link } from "@tanstack/react-router";

import { MODEL_LABEL } from "@/components/combinado/combinado-page";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useCouplePlan } from "@/hooks/use-couple-plan";
import { COMBINADO_ENABLED } from "@/lib/features";

/** Configurações → /combinado (plano, Task 4): mostra o plano ativo. Some com a chave desligada. */
export function CombinadoSettingsLink() {
  const { plan } = useCouplePlan();
  if (!COMBINADO_ENABLED) return null;
  return (
    <Card className="apple-card overflow-hidden border-primary/20">
      <CardHeader>
        <CardTitle>Nosso combinado</CardTitle>
        <CardDescription>
          Rendas, contas fixas, dia a dia, futuro e a forma de dividir ficam juntos numa tela só.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm font-medium">
          {plan
            ? `Combinado de agora: ${MODEL_LABEL[plan.model as keyof typeof MODEL_LABEL] ?? plan.model}`
            : "Vocês ainda não montaram o combinado."}
        </p>
        <Link
          to="/combinado"
          className="inline-flex items-center rounded-xl bg-primary px-4 py-2 font-bold text-primary-foreground"
        >
          Montar ou ajustar o combinado
        </Link>
      </CardContent>
    </Card>
  );
}
