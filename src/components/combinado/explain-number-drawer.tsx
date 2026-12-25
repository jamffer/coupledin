// "De onde veio" (docs/nova-tela-inicial.md, seção 3): a conta do livre linha a linha e os
// gastos pessoais do mês. Só leitura para os dois (pergunta aberta 4). Os mesmos textos para
// quem olha o próprio livre e o do par (R3): por isso "Parte de Ana", não "Sua parte".
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import type { CombinadoData } from "@/hooks/use-combinado";
import { addMonths, type Cents, type PersonId } from "@/lib/combinado";
import { formatCurrency } from "@/lib/utils";

const brl = (cents: Cents) => formatCurrency(cents / 100);
const money = (cents: Cents) => (cents < 0 ? `−${brl(-cents)}` : brl(cents));
const minusLine = (cents: Cents) => `− ${brl(cents)}`;

type Props = {
  person: PersonId | null;
  onClose: () => void;
  data: CombinadoData;
  month: string;
  monthLabel: (month: string) => string;
  monthName: (month: string) => string;
  nameOf: (id: string) => string;
};

export function ExplainNumberDrawer({ person, onClose, data, month, monthLabel, monthName, nameOf }: Props) {
  const free = person ? data.result.perPerson[person] : null;
  const name = person ? nameOf(person) : "";
  const byId = new Map(data.entries.map((e) => [e.id, e]));
  const personal = free ? free.personalEntryIds.map((id) => byId.get(id)).filter((e) => !!e) : [];

  return (
    <Sheet open={!!person} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="overflow-y-auto">
        {free && (
          <>
            <SheetHeader>
              <SheetTitle>De onde veio o livre de {name}</SheetTitle>
              <SheetDescription>{monthLabel(month)} · Os dois veem os mesmos valores</SheetDescription>
            </SheetHeader>
            <dl className="mt-6 space-y-3 text-sm tabular-nums">
              <Line label="Livre combinado no plano" value={brl(free.planFree)} />
              {free.carried > 0 && (
                <Line label={`Excesso trazido de ${monthName(addMonths(month, -1))}`} value={minusLine(free.carried)} />
              )}
              {free.overrunShare.daily > 0 && (
                <Line label={`Parte de ${name} no estouro do Dia a dia`} value={minusLine(free.overrunShare.daily)} />
              )}
              {free.overrunShare.fixed > 0 && (
                <Line label={`Parte de ${name} no estouro das Contas fixas`} value={minusLine(free.overrunShare.fixed)} />
              )}
              {free.personal !== 0 && (
                <Line
                  label={`Gastos pessoais de ${name} em ${monthName(month)}`}
                  value={free.personal > 0 ? minusLine(free.personal) : brl(-free.personal)}
                />
              )}
              <div className="flex justify-between border-t pt-3 font-bold">
                <dt>Livre agora</dt>
                <dd>{money(free.freeNow)}</dd>
              </div>
            </dl>

            <section className="mt-8 space-y-3">
              <h3 className="font-bold">Gastos pessoais neste mês</h3>
              {personal.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhum gasto pessoal registrado neste mês.</p>
              ) : (
                <ul className="space-y-2 text-sm">
                  {personal.map((e) => (
                    <li key={e.id} className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-medium">{data.descriptions[e.id] ?? e.installment?.label ?? "Lançamento"}</p>
                        <p className="text-xs text-muted-foreground">
                          {e.purchaseDate.slice(8, 10)}/{e.purchaseDate.slice(5, 7)}
                          {e.payer && e.payer !== person && (
                            <span className="ml-2 rounded-full bg-muted px-2">Pago por {nameOf(e.payer)}</span>
                          )}
                        </p>
                      </div>
                      <span className="tabular-nums">{money(e.amount)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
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
