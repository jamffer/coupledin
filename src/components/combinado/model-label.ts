import { formatCurrency } from "@/lib/utils";

export const MODEL_LABEL = {
  proportional: "Proporcional à renda",
  equal: "Meio a meio",
  equal_leftover: "Mesma sobra",
} as const;

/** Centavos em reais; negativo com o sinal − na frente (Designer 9), nunca "-R$ 0,00". */
export function signedMoney(cents: number): string {
  if (cents < 0) return `−${formatCurrency(-cents / 100)}`;
  return formatCurrency(Math.abs(cents) / 100);
}
