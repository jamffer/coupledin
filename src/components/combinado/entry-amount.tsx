// Valor de um lançamento nas listas do Combinado (Designer, item 7): gasto com "−", estorno com
// "+" e o selo "Estorno" (R11), gasto pago com meta (Futuro) sem sinal.
import type { CombinadoData } from "@/hooks/use-combinado";
import type { Cents } from "@/lib/combinado";
import { formatCurrency } from "@/lib/utils";

type ListEntry = CombinadoData["entries"][number];

const brl = (cents: Cents) => formatCurrency(cents / 100);

export function entryAmountText(e: Pick<ListEntry, "amount" | "part">): string {
  if (e.amount < 0) return `+${brl(-e.amount)}`;
  if (e.part === "goal") return brl(e.amount);
  return `−${brl(e.amount)}`;
}

export function EntryAmount({ entry }: { entry: Pick<ListEntry, "amount" | "part"> }) {
  return (
    <span className="flex shrink-0 items-center gap-2">
      {entry.amount < 0 && (
        // Cor provisória até a Task 1b trazer os tokens bg-free-positive-bg / text-free-positive.
        <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
          Estorno
        </span>
      )}
      <span className="text-sm font-bold tabular-nums">{entryAmountText(entry)}</span>
    </span>
  );
}

export function partLabel(e: ListEntry, nameOf: (id: string) => string): string {
  return e.part === "fixed"
    ? "Contas fixas"
    : e.part === "daily"
      ? "Dia a dia"
      : e.part === "goal"
        ? "Futuro"
        : `Livre · ${e.owner ? nameOf(e.owner) : ""}`;
}

/** Lista de lançamentos usada nos painéis "De onde veio". */
export function EntryList({
  entries,
  data,
  nameOf,
  empty,
  showPart = false,
  hidePayer,
}: {
  entries: ListEntry[];
  data: CombinadoData;
  nameOf: (id: string) => string;
  empty: string;
  showPart?: boolean;
  hidePayer?: string;
}) {
  if (entries.length === 0) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <ul className="space-y-2 text-sm">
      {entries.map((e) => (
        <li key={e.id} className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-medium">{data.descriptions[e.id] ?? e.installment?.label ?? "Lançamento"}</p>
            <p className="text-xs text-muted-foreground">
              {e.purchaseDate.slice(8, 10)}/{e.purchaseDate.slice(5, 7)}
              {showPart && ` · ${partLabel(e, nameOf)}`}
              {e.payer && e.payer !== hidePayer && (
                <span className="ml-2 rounded-full bg-muted px-2">Pago por {nameOf(e.payer)}</span>
              )}
            </p>
          </div>
          <EntryAmount entry={e} />
        </li>
      ))}
    </ul>
  );
}
