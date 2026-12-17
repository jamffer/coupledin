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
