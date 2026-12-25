// Valor de cada parcela em reais, calculado em centavos inteiros (D5). A conta antiga em
// ponto flutuante gravava valores como 0.15000000000000002 no banco.
import { splitInstallments, toCents } from "@/lib/combinado";

/** Parcelas de `total` (reais, positivo) em `count` vezes; a primeira leva o resto (R22). */
export function installmentAmounts(total: number, count: number): number[] {
  return splitInstallments(toCents(total), count).map((cents) => cents / 100);
}
