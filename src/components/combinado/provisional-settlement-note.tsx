// D4: com O Combinado ligado, o acerto antigo de Relatórios usa a cópia simplificada do plano
// (meio a meio vira 50/50, o plano do mês seguinte não é copiado e o cartão conta pelo fechamento).
// Até existir o Fechamento novo, o valor fica marcado como provisório.
import { Info } from "lucide-react";

import { COMBINADO_ENABLED } from "@/lib/features";

export function ProvisionalSettlementNote() {
  if (!COMBINADO_ENABLED) return null;
  return (
    <p
      role="note"
      className="mt-3 flex items-start gap-2 rounded-xl bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-300"
    >
      <Info size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
      <span>
        Valor provisório: este acerto ainda usa a conta antiga e pode não bater com O Combinado.
        Confira com o par antes de transferir.
      </span>
    </p>
  );
}
