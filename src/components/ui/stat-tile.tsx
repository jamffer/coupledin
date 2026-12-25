import type { LucideIcon } from "lucide-react";

import { FitNumber } from "@/components/ui/fit-number";
import { cn } from "@/lib/utils";

type Props = {
  icon: LucideIcon;
  label: string;
  value: string;
  /** Texto pequeno abaixo do valor (ex.: "Este mês"). */
  hint?: string;
  tone?: "neutral" | "positive" | "negative";
  onClick?: () => void;
  className?: string;
};

const TONE = {
  neutral: "bg-surface-2 text-foreground",
  positive: "bg-success/12 text-success",
  negative: "bg-destructive/12 text-destructive",
};

/** Cartão pequeno de número (Entradas, Débitos...). Clicável quando recebe onClick. */
export function StatTile({ icon: Icon, label, value, hint, tone = "neutral", onClick, className }: Props) {
  const content = (
    <>
      <span aria-hidden className={cn("flex h-10 w-10 items-center justify-center rounded-2xl", TONE[tone])}>
        <Icon size={18} />
      </span>
      <span className="mt-4 block text-sm text-muted-foreground">{label}</span>
      <FitNumber value={value} maxRem={1.5} className="mt-1 font-bold tracking-tight" />
      {hint && <span className="mt-0.5 block text-xs text-muted-foreground">{hint}</span>}
    </>
  );
  const base = cn("surface-card block min-h-11 w-full min-w-0 p-4 text-left md:p-5", className);
  if (!onClick) return <div className={base}>{content}</div>;
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        base,
        "transition-[box-shadow,transform] hover:shadow-raised active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
      )}
    >
      {content}
    </button>
  );
}
