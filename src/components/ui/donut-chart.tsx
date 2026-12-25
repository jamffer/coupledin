import type { Slice } from "@/lib/home-charts";
import { cn } from "@/lib/utils";

type Props = {
  label: string;
  slices: Slice[];
  formatValue: (value: number) => string;
  emptyText?: string;
  className?: string;
};

const COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
];
const R = 42;
const C = 2 * Math.PI * R;
const GAP = 2.5;

const percent = (value: number, total: number) => `${Math.round((value / total) * 100)}%`;

/** Rosca com legenda (cor, nome, valor e %). O total fica no centro. */
export function DonutChart({
  label,
  slices,
  formatValue,
  emptyText = "Sem dados neste período",
  className,
}: Props) {
  const total = slices.reduce((acc, s) => acc + s.value, 0);

  if (total <= 0) {
    return (
      <div
        className={cn(
          "flex min-h-40 items-center justify-center rounded-2xl bg-surface-2 p-6 text-center",
          className,
        )}
      >
        <p className="text-sm text-muted-foreground">{emptyText}</p>
      </div>
    );
  }

  let offset = 0;
  const arcs = slices.map((slice, i) => {
    const length = (slice.value / total) * C;
    const visible = slices.length > 1 ? Math.max(length - GAP, 0.5) : length;
    const arc = {
      slice,
      color: COLORS[i % COLORS.length],
      dash: `${visible} ${C - visible}`,
      offset: -offset,
    };
    offset += length;
    return arc;
  });
  const description = `${label}. ${slices.map((s) => `${s.label}: ${formatValue(s.value)} (${percent(s.value, total)})`).join("; ")}`;

  return (
    // Lado a lado só quando o próprio cartão tem largura (contêiner ≥ 28rem); senão empilha.
    <div className={cn("@container", className)}>
      <div className="flex flex-col items-center gap-6 @md:flex-row">
        <div className="relative h-40 w-40 shrink-0">
          <svg
            role="img"
            aria-label={description}
            viewBox="0 0 100 100"
            className="h-full w-full -rotate-90"
          >
            <circle cx="50" cy="50" r={R} fill="none" stroke="var(--surface-2)" strokeWidth="10" />
            {arcs.map((a) => (
              <circle
                key={a.slice.label}
                cx="50"
                cy="50"
                r={R}
                fill="none"
                stroke={a.color}
                strokeWidth="10"
                strokeDasharray={a.dash}
                strokeDashoffset={a.offset}
                strokeLinecap="butt"
              />
            ))}
          </svg>
          <div
            aria-hidden
            className="absolute inset-0 flex flex-col items-center justify-center text-center"
          >
            <span className="text-xs text-muted-foreground">Total</span>
            <span className="text-sm font-bold tabular-nums">{formatValue(total)}</span>
          </div>
        </div>
        <ul aria-label="Legenda" className="w-full min-w-0 space-y-2.5">
          {arcs.map((a) => (
            <li key={a.slice.label} className="flex items-center gap-3 text-sm">
              <span
                aria-hidden
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ background: a.color }}
              />
              <span className="min-w-0 flex-1 truncate">{a.slice.label}</span>
              <span className="shrink-0 tabular-nums text-muted-foreground">
                {formatValue(a.slice.value)}
              </span>
              <span className="w-10 shrink-0 text-right font-semibold tabular-nums">
                {percent(a.slice.value, total)}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
