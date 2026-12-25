import { useState } from "react";

import { cn } from "@/lib/utils";

export type FlowPoint = { key: string; label: string; income: number; expense: number };

type Props = {
  label: string;
  data: FlowPoint[];
  formatValue: (value: number) => string;
  emptyText?: string;
  className?: string;
};

const pct = (value: number, max: number) => `${max > 0 ? Math.round((value / max) * 100) : 0}%`;

/**
 * Entradas x Débitos por mês, em barras lado a lado. Tocar num mês mostra os dois
 * valores logo acima (começa no mês mais recente).
 */
export function FlowBarsChart({ label, data, formatValue, emptyText = "Sem movimento neste período", className }: Props) {
  const [selected, setSelected] = useState(data.length - 1);
  const max = Math.max(0, ...data.map((d) => Math.max(d.income, d.expense)));

  if (max <= 0) {
    return (
      <div className={cn("flex min-h-40 items-center justify-center rounded-2xl bg-surface-2 p-6 text-center", className)}>
        <p className="text-sm text-muted-foreground">{emptyText}</p>
      </div>
    );
  }

  const current = data[Math.min(selected, data.length - 1)];

  return (
    <div className={className}>
      <p data-testid="flow-detail" aria-live="polite" className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-sm">
        <span className="font-semibold capitalize">{current.label}</span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className="h-2.5 w-2.5 rounded-full bg-success" />
          <span className="text-muted-foreground">Entradas</span>
          <span className="font-semibold tabular-nums">{formatValue(current.income)}</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className="h-2.5 w-2.5 rounded-full bg-destructive" />
          <span className="text-muted-foreground">Débitos</span>
          <span className="font-semibold tabular-nums">{formatValue(current.expense)}</span>
        </span>
      </p>
      <div role="group" aria-label={label} className="mt-4 flex items-end gap-1 sm:gap-2">
        {data.map((d, i) => {
          const active = i === selected;
          return (
            <button
              key={d.key}
              type="button"
              aria-pressed={active}
              aria-label={`${d.label}: entradas ${formatValue(d.income)}, débitos ${formatValue(d.expense)}`}
              onClick={() => setSelected(i)}
              className={cn(
                "group flex min-h-11 min-w-0 flex-1 flex-col items-center gap-2 rounded-2xl px-1 pb-2 pt-3 transition-colors",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                active ? "bg-surface-2" : "hover:bg-surface-2/60",
              )}
            >
              <span aria-hidden className="flex h-32 w-full items-end justify-center gap-1 md:h-40 lg:h-60">
                <span
                  data-bar="income"
                  className={cn("w-2.5 rounded-full bg-success transition-opacity sm:w-3", !active && "opacity-75")}
                  style={{ height: pct(d.income, max) }}
                />
                <span
                  data-bar="expense"
                  className={cn("w-2.5 rounded-full bg-destructive transition-opacity sm:w-3", !active && "opacity-75")}
                  style={{ height: pct(d.expense, max) }}
                />
              </span>
              <span
                aria-hidden
                className={cn("text-xs", active ? "font-semibold text-foreground" : "text-muted-foreground")}
              >
                {d.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
