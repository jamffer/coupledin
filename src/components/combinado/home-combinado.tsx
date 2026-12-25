// Nova tela inicial (Task 5, docs/nova-tela-inicial.md). Primeira versão: livre de cada um,
// faixa do mês seguinte, Combinado do casal e os estados 1 a 6. Toda conta vem de
// computeFreeNow (via useCombinado); aqui só formatação. Fora desta versão: "De onde veio"
// e "Últimos lançamentos".
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { AlertTriangle, ChevronLeft, ChevronRight } from "lucide-react";

import { Button } from "@/components/ui/button";
import { EntryAmount, partLabel } from "@/components/combinado/entry-amount";
import { ExplainNumberDrawer } from "@/components/combinado/explain-number-drawer";
import { PartExplainDrawer, type ExplainPart } from "@/components/combinado/part-explain-drawer";
import { useCombinado, type CombinadoData } from "@/hooks/use-combinado";
import { useProfile } from "@/hooks/use-profile";
import { addMonths, monthInSaoPaulo, type Cents } from "@/lib/combinado";
import { FitNumber } from "@/components/ui/fit-number";
import { formatCurrency } from "@/lib/utils";

const MONTHS = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];

const monthName = (month: string) => MONTHS[Number(month.slice(5, 7)) - 1];
const monthLabel = (month: string) => {
  const name = monthName(month);
  return `${name[0].toUpperCase()}${name.slice(1)} ${month.slice(0, 4)}`;
};
/** Sempre com o sinal "−" explícito para negativo (Estado 5). */
const money = (cents: Cents) => (cents < 0 ? `−${formatCurrency(-cents / 100)}` : formatCurrency(cents / 100));
const minus = (cents: Cents) => `−${formatCurrency(cents / 100)}`;

type Props = { onRegister?: () => void };

export function HomeCombinado({ onRegister }: Props) {
  const [month, setMonth] = useState(() => monthInSaoPaulo(new Date()));
  const { status, data, refetch } = useCombinado(month);
  const { profile, partnerProfile } = useProfile();

  const nameOf = (id: string) =>
    id === profile?.id
      ? profile.display_name || "Você"
      : id === partnerProfile?.id
        ? partnerProfile.display_name || "Parceiro(a)"
        : "Parceiro(a)";

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 rounded-full bg-surface-2 p-1">
          <Button variant="ghost" size="icon" className="h-11 w-11 hover:bg-card" aria-label="Mês anterior" onClick={() => setMonth(addMonths(month, -1))}>
            <ChevronLeft />
          </Button>
          <span className="min-w-36 text-center font-semibold tabular-nums">{monthLabel(month)}</span>
          <Button variant="ghost" size="icon" className="h-11 w-11 hover:bg-card" aria-label="Próximo mês" onClick={() => setMonth(addMonths(month, 1))}>
            <ChevronRight />
          </Button>
        </div>
        {data && data.review.length > 0 && (
          <Link to="/revisar" className="inline-flex min-h-11 items-center rounded-full border border-border bg-card px-4 text-sm font-medium shadow-card">
            {data.review.length === 1 ? "1 item para revisar" : `${data.review.length} itens para revisar`}
          </Link>
        )}
      </header>

      {status === "loading" && <LoadingState />}
      {status === "error" && <ErrorState onRetry={() => refetch()} />}
      {status === "no_plan" && <EmptyState hasPartner={!!partnerProfile} />}
      {status === "no_income" && <IncompleteState />}
      {status === "ready" && data && onlyReview(data, month) && (
        <ReviewFirstState count={data.review.length} month={month} />
      )}
      {status === "ready" && data && !onlyReview(data, month) && (
        <ReadyState data={data} month={month} meId={profile?.id} nameOf={nameOf} onRegister={onRegister} />
      )}
    </div>
  );
}

function ReadyState({
  data,
  month,
  meId,
  nameOf,
  onRegister,
}: {
  data: CombinadoData;
  month: string;
  meId: string | undefined;
  nameOf: (id: string) => string;
  onRegister?: () => void;
}) {
  const { plan, result } = data;
  const [p0, p1] = plan.people;
  const next = result.nextInvoiceUsed;
  const [explain, setExplain] = useState<string | null>(null);
  const [explainPart, setExplainPart] = useState<ExplainPart | null>(null);
  return (
    <>
      <ExplainNumberDrawer
        person={explain}
        onClose={() => setExplain(null)}
        data={data}
        month={month}
        monthLabel={monthLabel}
        monthName={monthName}
        nameOf={nameOf}
      />
      <PartExplainDrawer
        part={explainPart}
        onClose={() => setExplainPart(null)}
        data={data}
        month={month}
        monthLabel={monthLabel}
        monthName={monthName}
        nameOf={nameOf}
      />
      <section aria-labelledby="livre-titulo" className="space-y-3">
        <h2 id="livre-titulo" className="text-eyebrow uppercase text-muted-foreground">
          Livre neste mês
        </h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 [&>*]:min-w-0">
          {plan.people.map((id) => (
            <FreeCard
              key={id}
              name={nameOf(id)}
              isMe={id === meId}
              free={result.perPerson[id]}
              month={month}
              onExplain={() => setExplain(id)}
            />
          ))}
        </div>
      </section>

      {next.total > 0 && (
        <section className="surface-card flex flex-wrap items-center justify-between gap-2 p-5">
          <div>
            <p className="font-bold tabular-nums">
              {money(next.total)} já usados de {monthName(next.month)}
            </p>
            <p className="text-sm text-muted-foreground">
              Compras no cartão com vencimento em {monthName(next.month)}. Não entram no livre de hoje.
            </p>
          </div>
          <Button variant="link" className="min-h-11 px-0" onClick={() => setExplainPart("next")}>
            Ver compras
          </Button>
        </section>
      )}

      <section aria-labelledby="combinado-titulo" className="surface-card space-y-3 p-5 md:p-6">
        <div className="flex items-center justify-between">
          <h2 id="combinado-titulo" className="text-title">
            Combinado do casal
          </h2>
          <Link to="/combinado" className="text-sm font-medium text-primary underline-offset-4 hover:underline">
            Ajustar combinado
          </Link>
        </div>
        <PartRow
          title="Dia a dia"
          onExplain={() => setExplainPart("daily")}
          overrun={result.overrun.daily}
          main={
            result.parts.daily.used === result.parts.daily.planned
              ? `${money(0)} restantes`
              : `Restam ${money(result.parts.daily.planned - result.parts.daily.used)}`
          }
          sub={`${money(result.parts.daily.used)} usados de ${money(result.parts.daily.planned)}`}
          shares={`(${minus(result.perPerson[p0].overrunShare.daily)} de ${nameOf(p0)} · ${minus(result.perPerson[p1].overrunShare.daily)} de ${nameOf(p1)})`}
        />
        <PartRow
          title="Contas fixas"
          onExplain={() => setExplainPart("fixed")}
          overrun={result.overrun.fixed}
          main={`${money(result.parts.fixed.planned)} previstos`}
          sub={
            result.overrun.fixed > 0
              ? `${money(result.parts.fixed.used)} de ${money(result.parts.fixed.planned)} previstos`
              : `${money(result.parts.fixed.used)} pagos até agora`
          }
          shares={`(${minus(result.perPerson[p0].overrunShare.fixed)} de ${nameOf(p0)} · ${minus(result.perPerson[p1].overrunShare.fixed)} de ${nameOf(p1)})`}
          note={
            result.plannedFixed.autoInstallments.length > 0
              ? [
                  money(result.plannedFixed.base),
                  ...result.plannedFixed.autoInstallments.map(
                    (item) => `${money(item.amount)} do ${item.label} (parcela ${item.index} de ${item.count})`,
                  ),
                ].join(" + ")
              : undefined
          }
        />
        <button
          type="button"
          onClick={() => setExplainPart("future")}
          className={`flex flex-wrap items-baseline justify-between gap-2 border-t pt-3 ${EXPLAIN_BUTTON}`}
        >
          <span className="font-medium">Futuro</span>
          {result.parts.future.contributed >= result.parts.future.planned && result.parts.future.planned > 0 ? (
            <span className="ml-auto block text-right tabular-nums">
              <span className="block font-bold">{money(result.parts.future.contributed)} aportados</span>
              <span className="block text-xs text-muted-foreground">Combinado do mês concluído</span>
            </span>
          ) : (
            <span className="ml-auto block text-right tabular-nums">
              <span className="block font-bold">{money(result.parts.future.planned)} combinados</span>
              <span className="block text-xs text-muted-foreground">
                {money(result.parts.future.contributed)} já aportados neste mês
              </span>
            </span>
          )}
        </button>
      </section>

      {onRegister && (
        <Button className="hidden min-h-12 w-full text-base md:flex" onClick={onRegister}>
          + Registrar gasto
        </Button>
      )}

      <RecentList data={data} month={month} nameOf={nameOf} onRegister={onRegister} />
    </>
  );
}

function RecentList({
  data,
  month,
  nameOf,
  onRegister,
}: {
  data: CombinadoData;
  month: string;
  nameOf: (id: string) => string;
  onRegister?: () => void;
}) {
  const label = (e: CombinadoData["entries"][number]) => partLabel(e, nameOf);
  // Entradas (neutral) não são gastos: ficam fora desta lista.
  const recent = data.entries
    .filter((e) => e.month === month && e.part !== "neutral")
    .sort((a, b) => b.purchaseDate.localeCompare(a.purchaseDate) || a.id.localeCompare(b.id))
    .slice(0, 5);

  return (
    <section aria-labelledby="recentes-titulo" className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 id="recentes-titulo" className="text-title">
          Últimos lançamentos
        </h2>
        <Link
          to="/transacoes"
          search={{ month, category: "all-cats", type: "all-types", responsible: "both" }}
          className="text-sm font-medium text-primary underline-offset-4 hover:underline">
          Ver todos
        </Link>
      </div>
      {recent.length === 0 ? (
        <div className="surface-card space-y-2 p-6 text-center">
          <p className="font-bold">Nenhum gasto registrado em {monthName(month)}</p>
          <p className="text-sm text-muted-foreground">
            Quando vocês registrarem uma compra, ela aparece aqui e atualiza o livre na hora.
          </p>
          {onRegister && (
            <Button className="min-h-11" onClick={onRegister}>
              + Registrar primeiro gasto
            </Button>
          )}
        </div>
      ) : (
        <ul aria-label="Últimos lançamentos" className="surface-card divide-y divide-border overflow-hidden">
          {recent.map((e) => (
            <li key={e.id} className="flex min-h-14 items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{data.descriptions[e.id] ?? e.installment?.label ?? "Lançamento"}</p>
                <p className="text-xs text-muted-foreground">
                  {e.purchaseDate.slice(8, 10)}/{e.purchaseDate.slice(5, 7)} · {label(e)}
                </p>
              </div>
              <EntryAmount entry={e} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function FreeCard({
  name,
  isMe,
  free,
  month,
  onExplain,
}: {
  name: string;
  isMe: boolean;
  free: CombinadoData["result"]["perPerson"][string];
  month: string;
  onExplain: () => void;
}) {
  const negative = free.freeNow < 0;
  // Só desenha o que já está calculado: quanto do livre combinado ainda resta.
  const remaining = free.planFree > 0 ? Math.min(Math.max(free.freeNow / free.planFree, 0), 1) : 0;
  return (
    <article
      className={
        negative
          ? "surface-raised space-y-3 border-[1.5px] border-destructive/50 p-6"
          : "surface-raised space-y-3 p-6"
      }
    >
      {negative && (
        <p className="inline-flex items-center gap-1 rounded-full bg-destructive/12 px-2.5 py-0.5 text-xs font-semibold text-destructive">
          <AlertTriangle size={14} aria-hidden /> Acima do livre
        </p>
      )}
      <p className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
        <span>Livre de {name}</span>
        {isMe && <span className="rounded-full bg-surface-2 px-2.5 py-0.5 text-xs font-semibold text-foreground">Você</span>}
      </p>
      <FitNumber
        value={money(free.freeNow)}
        maxRem={2.75}
        className={negative ? "font-bold tracking-tight text-destructive" : "font-bold tracking-tight"}
      />
      {!negative && free.planFree > 0 && (
        <div aria-hidden className="h-1.5 w-full overflow-hidden rounded-full bg-surface-2">
          <div className="h-full rounded-full bg-brand" style={{ width: `${remaining * 100}%` }} />
        </div>
      )}
      {negative ? (
        <p className="text-sm tabular-nums">
          Passou {money(-free.freeNow)} do livre de {monthName(month)}
        </p>
      ) : (
        <p className="text-sm text-muted-foreground tabular-nums">de {money(free.planFree)} combinados</p>
      )}
      {free.overrunShare.daily > 0 && (
        <p className="text-xs text-muted-foreground tabular-nums">
          Inclui {minus(free.overrunShare.daily)} do estouro do Dia a dia
        </p>
      )}
      {free.overrunShare.fixed > 0 && (
        <p className="text-xs text-muted-foreground tabular-nums">
          Inclui {minus(free.overrunShare.fixed)} do estouro das Contas fixas
        </p>
      )}
      <Button variant="secondary" size="sm" className="min-h-11 px-4" onClick={onExplain}>
        Ver de onde veio
      </Button>
    </article>
  );
}

/** Linha clicável que abre o "De onde veio" (Designer, item 4). */
const EXPLAIN_BUTTON =
  "w-full min-h-11 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-xl";

function PartRow({
  title,
  overrun,
  main,
  sub,
  shares,
  note,
  onExplain,
}: {
  title: string;
  overrun: Cents;
  main: string;
  sub: string;
  shares: string;
  note?: string;
  onExplain: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onExplain}
      className={
        overrun > 0
          ? `flex flex-wrap items-baseline justify-between gap-2 border border-warning/40 bg-warning/10 p-3 ${EXPLAIN_BUTTON}`
          : `flex flex-wrap items-baseline justify-between gap-2 border-t pt-3 ${EXPLAIN_BUTTON}`
      }
    >
      <span className="font-medium">{title}</span>
      <span className="ml-auto block text-right tabular-nums">
        {overrun > 0 ? (
          <span className="inline-flex items-center gap-1 font-bold">
            <AlertTriangle size={14} aria-hidden /> Passou {money(overrun)}
          </span>
        ) : (
          <span className="block font-bold">{main}</span>
        )}
        <span className="block text-xs text-muted-foreground">
          {overrun > 0 ? `${sub} · Já descontado do livre ${shares}` : sub}
        </span>
        {note && <span className="block text-xs text-muted-foreground">{note}</span>}
      </span>
    </button>
  );
}

function LoadingState() {
  return (
    <div aria-busy="true" className="space-y-4">
      <span className="sr-only">Carregando o combinado do mês...</span>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 [&>*]:min-w-0">
        <div className="h-44 animate-pulse rounded-3xl bg-surface-2" />
        <div className="h-44 animate-pulse rounded-3xl bg-surface-2" />
      </div>
      <div className="surface-card space-y-2 p-4">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-16 animate-pulse rounded-2xl bg-surface-2" />
        ))}
      </div>
    </div>
  );
}

function ErrorState({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert" className="surface-card space-y-3 p-6 text-center">
      <AlertTriangle className="mx-auto text-destructive" aria-hidden />
      <p className="font-bold">Não conseguimos carregar o combinado deste mês</p>
      <p className="text-sm text-muted-foreground">Confira sua conexão e tente de novo. Nenhum dado foi perdido.</p>
      <Button className="min-h-11" onClick={onRetry}>
        Tentar de novo
      </Button>
    </div>
  );
}

function EmptyState({ hasPartner }: { hasPartner: boolean }) {
  return (
    <div className="surface-raised space-y-4 p-6 md:p-8">
      <h2 className="text-title">Combinem o mês para ver o livre de cada um</h2>
      <p className="text-sm text-muted-foreground">
        Com as rendas e as três partes do casal (Contas fixas, Dia a dia e Futuro), o CoupleDin calcula quanto sobra
        livre para cada pessoa.
      </p>
      <ol className="space-y-1 text-sm">
        <li>1. Informem as rendas e como dividir</li>
        <li>2. Definam Contas fixas, Dia a dia e Futuro</li>
        <li>3. Veja na hora quanto cada um tem livre no mês</li>
      </ol>
      {hasPartner ? (
        <Link
          to="/combinado"
          className="inline-flex min-h-12 items-center rounded-full bg-primary px-6 font-semibold text-primary-foreground shadow-card"
        >
          Montar nosso combinado
        </Link>
      ) : (
        // /combinado só abre com os dois no espaço: o convite é a ação principal (Designer, item 2).
        <div className="space-y-3 rounded-2xl bg-surface-2 p-4 text-sm">
          <p className="font-medium">Aguardando seu par entrar no espaço</p>
          <p className="text-muted-foreground">
            Assim que o convite for aceito, vocês montam o combinado juntos. Os dois veem todos os gastos.
          </p>
          <Link
            to="/invite"
            className="inline-flex min-h-12 items-center rounded-full bg-primary px-6 font-semibold text-primary-foreground shadow-card"
          >
            Compartilhar convite
          </Link>
        </div>
      )}
    </div>
  );
}

/** Tudo o que pesa no mês está sem parte: o livre sairia errado (plano, Task 5). */
function onlyReview(data: CombinadoData, month: string) {
  return data.review.length > 0 && !data.entries.some((e) => e.month === month);
}

// Texto aprovado pelo CEO (revisão do Designer, 25/12).
function ReviewFirstState({ count, month }: { count: number; month: string }) {
  return (
    <div className="surface-card space-y-3 p-6">
      <h2 className="text-xl font-bold">
        Antes de mostrar o livre, revisem {count === 1 ? "1 lançamento" : `${count} lançamentos`} de{" "}
        {monthName(month)}
      </h2>
      <p className="text-sm text-muted-foreground">
        Escolham se cada gasto é do casal ou pessoal. Assim o livre de cada um aparece certo.
      </p>
      <Link
        to="/revisar"
        className="inline-flex min-h-12 items-center rounded-full bg-primary px-6 font-semibold text-primary-foreground shadow-card"
      >
        Revisar lançamentos
      </Link>
    </div>
  );
}

function IncompleteState() {
  return (
    <div className="surface-card space-y-3 p-6">
      <h2 className="text-title">Falta pouco para liberar o livre de vocês</h2>
      <Link
        to="/combinado"
        className="inline-flex min-h-12 items-center rounded-full bg-primary px-6 font-semibold text-primary-foreground shadow-card"
      >
        Continuar combinado
      </Link>
    </div>
  );
}
