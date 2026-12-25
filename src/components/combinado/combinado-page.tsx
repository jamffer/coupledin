import { PendingPlanBanner } from "@/components/combinado/pending-plan-banner";
import { PlanForm, type PlanFormPerson } from "@/components/combinado/plan-form";
import { useCouplePlan } from "@/hooks/use-couple-plan";
import { useProfile } from "@/hooks/use-profile";
import { COMBINADO_ENABLED } from "@/lib/features";
import { formatCurrency } from "@/lib/utils";

export const MODEL_LABEL = {
  proportional: "Proporcional à renda",
  equal: "Meio a meio",
  equal_leftover: "Mesma sobra",
} as const;

const money = (cents: number) => formatCurrency(cents / 100);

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
  if (!partnerProfile?.id) {
    return (
      <p>
        Seu par ainda não entrou no espaço. Quando o convite for aceito, vocês montam o combinado
        juntos.
      </p>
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

  return (
    <div className="space-y-6">
      <PendingPlanBanner />
      {plan ? (
        <section aria-label="Combinado de agora" className="rounded-xl border p-4 text-sm tabular-nums">
          <p className="font-medium">Combinado de agora: {MODEL_LABEL[plan.model]}</p>
          <p>
            Contas fixas {money(plan.fixed_cents)} · Dia a dia {money(plan.daily_cents)} · Futuro{" "}
            {money(plan.future_cents)}
          </p>
          <p className="text-muted-foreground">Vale desde {monthLabel(plan.starts_month)}.</p>
        </section>
      ) : (
        <p>Vocês ainda não têm um combinado. Preencham as rendas e as três partes.</p>
      )}
      {couplePlan.upcoming && (
        <p className="text-sm">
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
