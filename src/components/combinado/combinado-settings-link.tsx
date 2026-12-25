import { Link } from "@tanstack/react-router";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { COMBINADO_ENABLED } from "@/lib/features";

/** Configurações → /combinado (plano, Task 4). Some com a chave desligada. */
export function CombinadoSettingsLink() {
  if (!COMBINADO_ENABLED) return null;
  return (
    <Card className="apple-card overflow-hidden border-primary/20">
      <CardHeader>
        <CardTitle>Nosso combinado</CardTitle>
        <CardDescription>
          Rendas, contas fixas, dia a dia, futuro e a forma de dividir ficam juntos numa tela só.
        </CardDescription>
      </CardHeader>
      <CardContent>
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
