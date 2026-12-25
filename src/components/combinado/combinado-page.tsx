import { Link } from "@tanstack/react-router";

import { MODEL_LABEL, signedMoney } from "@/components/combinado/model-label";
import { PendingPlanBanner } from "@/components/combinado/pending-plan-banner";
import { PlanForm, type PlanFormPerson } from "@/components/combinado/plan-form";
import { Button } from "@/components/ui/button";
import { useCouplePlan } from "@/hooks/use-couple-plan";
import { useProfile } from "@/hooks/use-profile";
import { computePlan, planFromRow } from "@/lib/combinado";
import { COMBINADO_ENABLED } from "@/lib/features";

export { MODEL_LABEL } from "@/components/combinado/model-label";

const money = signedMoney;

function monthLabel(isoDay: string): string {
  return new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${isoDay.slice(0, 7)}-01T12:00:00Z`),
  );
}

// Tela /combinado: o plano que vale agora, a proposta pendente e o formulário para propor.
export function CombinadoPage() {
  const { profile, partnerProfile } = useProfile();
  const couplePlan = useCouplePlan();

  if (!COMBINADO_ENABLED) {
    return <p className="text-muted-foreground">O combinado do casal ainda não está disponível.</p>;
  }
  if (!profile?.id) return null;
  if (couplePlan.isLoading) {
    return (
      <div aria-busy="true" aria-label="Carregando o combinado" className="space-y-4">
        <div className="h-24 animate-pulse rounded-2xl bg-muted" />
        <div className="h-64 animate-pulse rounded-2xl bg-muted" />
      </div>
    );
  }
  if (couplePlan.error) {
    return (
      <div role="alert" className="rounded-2xl border bg-card p-6 space-y-3">
        <p className="font-medium">Não conseguimos carregar o combinado.</p>
        <Button className="min-h-11" variant="outline" onClick={() => couplePlan.refetch()}>
          Tentar de novo
        </Button>
      </div>
    );
  }
  if (!partnerProfile?.id) {
    return (
      <div className="rounded-2xl border bg-card p-6 space-y-3">
        <p className="text-lg font-semibold">Falta seu par entrar no espaço</p>
        <p className="text-muted-foreground">
          Quando o convite for aceito, vocês montam o combinado juntos.
        </p>
        <Link
          to="/invite"
          className="inline-flex min-h-11 items-center rounded-xl bg-primary px-5 font-bold text-primary-foreground"
        >
          Compartilhar convite
        </Link>
      </div>
    );
  }

  const me: PlanFormPerson = { id: profile.id, name: profile.display_name?.trim() || "Você" };
  const partner: PlanFormPerson = {
    id: partnerProfile.id,
    name: partnerProfile.display_name?.trim() || "Seu par",
  };
  // Quem criou o espaço primeiro: fica com o centavo do arredondamento (R22), como no banco.
  // creatorId já vem com o desempate do banco (perfil mais antigo, depois id); a ordem pelo
  // id só vale se nem os perfis vierem.
  const ordered = [me, partner].sort((x, y) => (x.id < y.id ? -1 : 1));
  const people: [PlanFormPerson, PlanFormPerson] =
    couplePlan.creatorId === partner.id
      ? [partner, me]
      : couplePlan.creatorId === me.id
        ? [me, partner]
        : [ordered[0], ordered[1]];

  const plan = couplePlan.plan;
  const initial = plan
    ? {
        incomes: plan.incomes,
        model: plan.model,
        fixed: plan.fixed_cents,
        daily: plan.daily_cents,
        future: plan.future_cents,
      }
    : undefined;

  // Livre de cada um no plano de agora (Designer 9); sem número se o plano não fecha (R6).
  let free: Record<string, number> | null = null;
  if (plan) {
    try {
      const result = computePlan(planFromRow(plan, couplePlan.creatorId));
      if (result.status === "ok" || result.status === "negative_free") free = result.free;
    } catch {
      free = null;
    }
  }

  return (
    <div className="space-y-6">
      <PendingPlanBanner showLink={false} />
      {plan ? (
        <section
          aria-label="Combinado de agora"
          className="rounded-xl border bg-card p-4 text-sm tabular-nums space-y-1"
        >
          <p className="font-medium">Combinado de agora: {MODEL_LABEL[plan.model]}</p>
          <p>
            Contas fixas {money(plan.fixed_cents)} · Dia a dia {money(plan.daily_cents)} · Futuro{" "}
            {money(plan.future_cents)}
          </p>
          {free && free[people[0].id] !== undefined && free[people[1].id] !== undefined && (
            <p>
              Livre: {people[0].name} {money(free[people[0].id])} · {people[1].name}{" "}
              {money(free[people[1].id])}
            </p>
          )}
          <p className="text-muted-foreground">Vale desde {monthLabel(plan.starts_month)}.</p>
        </section>
      ) : (
        <p>Vocês ainda não têm um combinado. Preencham as rendas e as três partes.</p>
      )}
      {couplePlan.upcoming && (
        <p className="rounded-xl border bg-muted/50 p-3 text-sm">
          Já aceito para {monthLabel(couplePlan.upcoming.starts_month)}:{" "}
          {MODEL_LABEL[couplePlan.upcoming.model]}.
        </p>
      )}
      <PlanForm
        key={plan?.id ?? "novo"}
        people={people}
        currentMonth={couplePlan.currentMonth}
        initial={initial}
        isPending={couplePlan.propose.isPending}
        upcomingMonth={couplePlan.upcoming?.starts_month.slice(0, 7) ?? null}
        onPropose={(input) => couplePlan.propose.mutate(input)}
      />
    </div>
  );
}
