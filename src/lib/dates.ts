/**
 * Datas do banco vêm como "YYYY-MM-DD" (coluna DATE). `new Date("2026-06-01")`
 * interpreta isso como meia-noite UTC, que no Brasil vira 31/05 às 21h e joga
 * o lançamento para o mês anterior. Estas funções leem a data no fuso local.
 */
export function parseLocalDate(value: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (match) return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return new Date(value);
}

/** "2026-06-01" -> "2026-06" */
export function monthKey(value: string): string {
  return value.slice(0, 7);
}

/** Fuso do casal. O servidor (Vercel) roda em UTC, então o fuso vai explícito. */
export const APP_TIME_ZONE = "America/Sao_Paulo";

/**
 * Data de hoje ("YYYY-MM-DD") no fuso do Brasil.
 * Evita `toISOString()`, que depois das 21h já está no dia seguinte (UTC).
 */
export function todayISO(now: Date = new Date(), timeZone: string = APP_TIME_ZONE): string {
  // en-CA formata como YYYY-MM-DD
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Date -> "YYYY-MM-DD" pelo dia do calendário local (ex.: data escolhida num calendário). */
export function toISODate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Soma dias a uma data civil "YYYY-MM-DD", sem passar por UTC. */
export function addDaysISO(value: string, days: number): string {
  const date = parseLocalDate(value);
  date.setDate(date.getDate() + days);
  return toISODate(date);
}

/** "2026-12-10" (ou timestamp) -> "10/12/2026". Vazio ou inválido -> "". */
export function formatDateBR(value: string | null | undefined): string {
  if (!value) return "";
  const date = parseLocalDate(value);
  if (isNaN(date.getTime())) return "";
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
}
