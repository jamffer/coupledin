// "De onde veio" das partes do casal e da faixa do mês seguinte (Designer, item 4; R9, R12, R14).
// Só leitura e com os mesmos valores para os dois (R3). Toda conta vem de computeFreeNow.
import { EntryList } from "@/components/combinado/entry-amount";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import type { CombinadoData } from "@/hooks/use-combinado";
import type { Cents } from "@/lib/combinado";
import { formatCurrency } from "@/lib/utils";

export type ExplainPart = "daily" | "fixed" | "future" | "next";

const brl = (cents: Cents) => formatCurrency(cents / 100);
const minusLine = (cents: Cents) => `− ${brl(cents)}`;

type Props = {
  part: ExplainPart | null;
  onClose: () => void;
  data: CombinadoData;
  month: string;
  monthLabel: (month: string) => string;
  monthName: (month: string) => string;
  nameOf: (id: string) => string;
};

export function PartExplainDrawer({ part, onClose, data, month, monthLabel, monthName, nameOf }: Props) {
  const { result, plan } = data;
  const byId = new Map(data.entries.map((e) => [e.id, e]));
  const pick = (ids: string[]) => ids.map((id) => byId.get(id)).filter((e) => !!e);
  const title =
    part === "daily"
      ? "De onde veio o Dia a dia"
      : part === "fixed"
        ? "De onde vieram as Contas fixas"
        : part === "future"
          ? "De onde veio o Futuro"
          : `Já usados de ${monthName(result.nextInvoiceUsed.month)}`;
  const shares = (key: "daily" | "fixed") =>
    plan.people.map((id) => (
      <Line key={id} label={`Parte de ${nameOf(id)}`} value={minusLine(result.perPerson[id].overrunShare[key])} />
    ));

  return (
    <Sheet open={!!part} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="overflow-y-auto">
        {part && (
          <>
            <SheetHeader>
              <SheetTitle>{title}</SheetTitle>
              <SheetDescription>
                {monthLabel(part === "next" ? result.nextInvoiceUsed.month : month)} · Os dois veem os mesmos valores
              </SheetDescription>
            </SheetHeader>

            {part === "daily" && (
              <>
                <dl className="mt-6 space-y-3 text-sm tabular-nums">
                  <Line label="Reservado no plano" value={brl(result.parts.daily.planned)} />
                  <Line label="Usado até agora" value={minusLine(result.parts.daily.used)} />
                  {result.overrun.daily > 0 ? (
                    <>
                      <Total label="Estouro, já descontado do livre" value={minusLine(result.overrun.daily)} />
                      {shares("daily")}
                    </>
                  ) : (
                    <Total label="Restam" value={brl(result.parts.daily.planned - result.parts.daily.used)} />
                  )}
                </dl>
                <List title="Gastos do Dia a dia">
                  <EntryList
                    entries={pick(result.parts.daily.entryIds)}
                    data={data}
                    nameOf={nameOf}
                    empty="Nenhum gasto do Dia a dia neste mês."
                  />
                </List>
              </>
            )}

            {part === "fixed" && (
              <>
                <dl className="mt-6 space-y-3 text-sm tabular-nums">
                  <Line label="Previsto no plano" value={brl(result.plannedFixed.base)} />
                  {result.plannedFixed.autoInstallments.map((item) => (
                    <Line
                      key={`${item.label}-${item.index}`}
                      label={`${item.label}, parcela ${item.index} de ${item.count}`}
                      value={`+ ${brl(item.amount)}`}
                    />
                  ))}
                  <Total label="Total previsto" value={brl(result.plannedFixed.total)} />
                  <Line label="Pago até agora" value={brl(result.parts.fixed.used)} />
                  {result.overrun.fixed > 0 && (
                    <>
                      <Total label="Estouro, já descontado do livre" value={minusLine(result.overrun.fixed)} />
                      {shares("fixed")}
                    </>
                  )}
                </dl>
                <List title="Contas fixas do mês">
                  <EntryList
                    entries={pick(result.parts.fixed.entryIds)}
                    data={data}
                    nameOf={nameOf}
                    empty="Nenhuma conta fixa registrada neste mês."
                  />
                </List>
              </>
            )}

            {part === "future" && (
              <dl className="mt-6 space-y-3 text-sm tabular-nums">
                <Line label="Combinado no plano" value={brl(result.parts.future.planned)} />
                <Line label="Aportado neste mês" value={brl(result.parts.future.contributed)} />
                {result.parts.future.contributed >= result.parts.future.planned ? (
                  <Total label="Combinado do mês concluído" value="" />
                ) : (
                  <Total
                    label="Falta aportar"
                    value={brl(result.parts.future.planned - result.parts.future.contributed)}
                  />
                )}
                <p className="text-xs text-muted-foreground">
                  Aporte não é gasto: fica guardado nas metas e não entra no livre.
                </p>
              </dl>
            )}

            {part === "next" && (
              <>
                <dl className="mt-6 space-y-3 text-sm tabular-nums">
                  <Total label="Total no cartão" value={brl(result.nextInvoiceUsed.total)} />
                  <p className="text-xs text-muted-foreground">
                    Compras com vencimento em {monthName(result.nextInvoiceUsed.month)}. Não entram no livre de hoje.
                  </p>
                </dl>
                <List title="Compras">
                  <EntryList
                    entries={pick(result.nextInvoiceUsed.entryIds)}
                    data={data}
                    nameOf={nameOf}
                    empty="Nenhuma compra para o mês seguinte."
                    showPart
                  />
                </List>
              </>
            )}
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function Total({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3 border-t pt-3 font-bold">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function List({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-8 space-y-3">
      <h3 className="font-bold">{title}</h3>
      {children}
    </section>
  );
}
