import { Button } from "@/components/ui/button";
import { useCouplePlan } from "@/hooks/use-couple-plan";
import { useProfile } from "@/hooks/use-profile";
import { computePlan, planFromRow } from "@/lib/combinado";
import { formatCurrency } from "@/lib/utils";

// Aviso da proposta pendente do combinado (R2), na tela inicial com a chave ligada.
// Textos provisórios: docs/nova-tela-inicial.md não define este aviso.

function monthLabel(month: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${month}-01T12:00:00Z`));
}

const money = (cents: number) => formatCurrency(cents / 100);

export function PendingPlanBanner() {
  const { profile, partnerProfile } = useProfile();
  const { proposal, creatorId, accept, reject, resend } = useCouplePlan();
  if (proposal.kind === "none" || !profile?.id) return null;

  const partnerName = partnerProfile?.display_name?.trim() || "Seu par";
  const plan = proposal.plan;
  const busy = accept.isPending || reject.isPending || resend.isPending;
  const when = monthLabel(proposal.startsMonth);

  // Livre de cada um só quando o plano fecha; nada de número falso (R6).
  let free: { mine: number; partner: number } | null = null;
  if (proposal.kind !== "expired") {
    try {
      const result = computePlan(planFromRow(plan, creatorId));
      const partnerId = Object.keys(plan.incomes).find((id) => id !== profile.id);
      if ((result.status === "ok" || result.status === "negative_free") && partnerId) {
        free = { mine: result.free[profile.id], partner: result.free[partnerId] };
      }
    } catch {
      free = null;
    }
  }

  return (
    <section
      aria-label="Proposta de combinado"
      className="rounded-xl border bg-card p-4 text-card-foreground space-y-3"
    >
      {proposal.kind === "needs_answer" && (
        <p className="font-medium">
          {partnerName} propôs um novo combinado a partir de {when}.
        </p>
      )}
      {proposal.kind === "waiting_partner" && (
        <p className="font-medium">
          Você propôs um novo combinado a partir de {when}. Falta {partnerName} aceitar.
        </p>
      )}
      {proposal.kind === "expired" && (
        <p className="font-medium">
          A proposta de combinado era para {when}, que já passou. Vocês podem reenviá-la para
          este mês ou dispensá-la.
        </p>
      )}

      {free && (
        <ul className="text-sm tabular-nums space-y-1">
          <li>Seu livre: {money(free.mine)}</li>
          <li>
            Livre de {partnerName}: {money(free.partner)}
          </li>
        </ul>
      )}

      <div className="flex flex-wrap gap-2">
        {proposal.kind === "needs_answer" && (
          <>
            <Button className="min-h-11" disabled={busy} onClick={() => accept.mutate(plan.id)}>
              Aceitar
            </Button>
            <Button
              className="min-h-11"
              variant="outline"
              disabled={busy}
              onClick={() => reject.mutate(plan.id)}
            >
              Recusar
            </Button>
          </>
        )}
        {proposal.kind === "waiting_partner" && (
          <Button
            className="min-h-11"
            variant="outline"
            disabled={busy}
            onClick={() => reject.mutate(plan.id)}
          >
            Cancelar proposta
          </Button>
        )}
        {proposal.kind === "expired" && (
          <>
            <Button className="min-h-11" disabled={busy} onClick={() => resend.mutate()}>
              Reenviar para este mês
            </Button>
            <Button
              className="min-h-11"
              variant="outline"
              disabled={busy}
              onClick={() => reject.mutate(plan.id)}
            >
              Dispensar
            </Button>
          </>
        )}
      </div>
    </section>
  );
}
