/**
 * Campo de valor em texto (teclado decimal do celular). Aceita "12,50", "1.234,56", "12.5" e "1500".
 * Com vírgula: os pontos são milhar, exceto quando o último ponto vem depois da última vírgula
 * ("1,234.56", formato em inglês colado): aí a vírgula é milhar e o ponto é decimal.
 * Sem vírgula: um ponto seguido de 1 ou 2 dígitos é decimal; fora isso, os pontos são milhar.
 * Vazio ou sem número vira 0.
 */
export function parseAmountInput(raw: string): number {
  const text = raw.replace(/[^\d.,]/g, "");
  if (!/\d/.test(text)) return 0;
  let normalized: string;
  if (text.includes(",") && text.lastIndexOf(".") > text.lastIndexOf(",")) {
    normalized = text.replace(/,/g, "");
  } else if (text.includes(",")) {
    normalized = text.replace(/\./g, "").replace(",", ".").replace(/,/g, "");
  } else if (/^\d*\.\d{1,2}$/.test(text)) {
    normalized = text;
  } else {
    normalized = text.replace(/\./g, "");
  }
  const value = Number(normalized);
  return Number.isFinite(value) ? Math.round(value * 100) / 100 : 0;
}

/** Texto mostrado no campo durante a digitação: sem sinal de menos (o tipo já diz se é saída). */
export function sanitizeAmountText(raw: string): string {
  return raw.replace(/-/g, "");
}

/** Valor salvo de volta no campo (edição): "12,50", "300"; 0 vira campo vazio. */
export function formatAmountInput(value: number): string {
  if (!value) return "";
  return Number.isInteger(value) ? String(value) : value.toFixed(2).replace(".", ",");
}
