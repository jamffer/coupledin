import { useId } from "react";

import { smoothPath, type SeriesPoint } from "@/lib/home-charts";
import { cn } from "@/lib/utils";

type Props = {
  /** Descrição curta do gráfico; os valores vão junto para leitor de tela. */
  label: string;
  points: SeriesPoint[];
  formatValue: (value: number) => string;
  className?: string;
  /** Mostra os meses embaixo. */
  showLabels?: boolean;
};

const W = 320;
const H = 120;
const PAD = 8;

/** Linha suave com área em degradê e o último ponto destacado. Só SVG, sem animação. */
export function SmoothLineChart({ label, points, formatValue, className, showLabels = true }: Props) {
  const gradientId = useId();
  const description = `${label}. ${points.map((p) => `${p.label}: ${formatValue(p.value)}`).join("; ")}`;

  if (points.length < 2) {
    return (
      <div role="img" aria-label={description} className={cn("h-24", className)}>
        <span className="sr-only">{description}</span>
      </div>
    );
  }

  const values = points.map((p) => p.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const xy: Array<[number, number]> = points.map((p, i) => [
    PAD + (i * (W - PAD * 2)) / (points.length - 1),
    // Linha reta no meio quando todos os valores são iguais.
    max === min ? H / 2 : PAD + (1 - (p.value - min) / span) * (H - PAD * 2),
  ]);
  const line = smoothPath(xy);
  const area = `${line} L${xy[xy.length - 1][0]},${H} L${xy[0][0]},${H} Z`;
  const last = xy[xy.length - 1];

  return (
    <figure className={cn("w-full", className)}>
      <svg
        role="img"
        aria-label={description}
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="h-28 w-full overflow-visible md:h-36"
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--chart-line)" stopOpacity="0.28" />
            <stop offset="100%" stopColor="var(--chart-line)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={area} fill={`url(#${gradientId})`} stroke="none" />
        <path
          data-line
          d={line}
          fill="none"
          stroke="var(--chart-line)"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
        <circle cx={last[0]} cy={last[1]} r="7" fill="var(--chart-line)" opacity="0.2" />
        <circle cx={last[0]} cy={last[1]} r="3.5" fill="var(--chart-line)" />
      </svg>
      {showLabels && (
        <figcaption aria-hidden className="mt-2 flex justify-between text-xs text-muted-foreground">
          {points.map((p, i) => (
            <span key={p.key} className={i === points.length - 1 ? "font-semibold text-foreground" : undefined}>
              {p.label}
            </span>
          ))}
        </figcaption>
      )}
    </figure>
  );
}
