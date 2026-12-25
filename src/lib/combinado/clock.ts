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

const DAY_FORMAT = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** "YYYY-MM-DD" em Brasília para o instante `at`. */
export function dateInSaoPaulo(at: Date): string {
  if (Number.isNaN(at.getTime())) throw new RangeError("data inválida para calcular o dia");
  const parts = DAY_FORMAT.formatToParts(at);
  const get = (type: string) => parts.find((p) => p.type === type)?.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}
