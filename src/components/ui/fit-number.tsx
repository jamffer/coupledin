import type React from "react";

import { cn } from "@/lib/utils";

type Props = {
  value: string;
  /** Tamanho máximo da fonte, em rem. */
  maxRem: number;
  className?: string;
};

/**
 * Número que sempre cabe inteiro na largura disponível: a fonte vai até `maxRem`
 * e encolhe quando o valor é longo (ex.: R$ 1.234.567,89) ou a tela é estreita.
 * Nunca corta com reticências, para não esconder parte de um valor em dinheiro.
 */
export function FitNumber({ value, maxRem, className }: Props) {
  // ~0,62em por caractere em negrito com algarismos tabulares (margem de segurança).
  const chars = Math.max(value.length, 1);
  return (
    <span className="block min-w-0 @container">
      <span
        className={cn("block whitespace-nowrap tabular-nums [font-size:var(--fit-size)]", className)}
        style={{ "--fit-size": `min(${maxRem}rem, calc(100cqi / (${chars} * 0.62)))` } as React.CSSProperties}
      >
        {value}
      </span>
    </span>
  );
}
