// Mês atual no fuso do app (America/Sao_Paulo), o mesmo que o banco usa em
// couple_plan_current_month(). Recebe a data de fora para o módulo continuar puro.

const FORMAT = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "2-digit",
});

/** "YYYY-MM" em Brasília para o instante `now`. */
export function monthInSaoPaulo(now: Date): string {
  if (Number.isNaN(now.getTime())) throw new RangeError("data inválida para calcular o mês");
  const parts = FORMAT.formatToParts(now);
  const year = parts.find((p) => p.type === "year")?.value;
  const month = parts.find((p) => p.type === "month")?.value;
  return `${year}-${month}`;
}
