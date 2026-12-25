// R9: a compra no cartão pesa no mês do VENCIMENTO da fatura. Datas como texto
// ("YYYY-MM-DD" e "YYYY-MM"), sem Date nem fuso: o mesmo texto dá sempre o mesmo mês.

const MONTH_RE = /^(\d{4})-(\d{2})$/;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function daysInMonth(year: number, month: number): number {
  if (month === 2) return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

function format(year: number, month: number): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}`;
}

export function parseMonth(month: string): { year: number; month: number } {
  const match = MONTH_RE.exec(month);
  const m = match ? Number(match[2]) : 0;
  if (!match || m < 1 || m > 12) throw new RangeError(`mês inválido: ${month}`);
  return { year: Number(match[1]), month: m };
}

export function parseDate(date: string): { year: number; month: number; day: number } {
  const match = DATE_RE.exec(date);
  if (!match) throw new RangeError(`data inválida: ${date}`);
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) {
    throw new RangeError(`data inválida: ${date}`);
  }
  return { year, month, day };
}

/** Confere um "YYYY-MM" e diz qual campo está errado, em português. */
export function assertMonth(value: unknown, label: string): asserts value is string {
  try {
    if (typeof value !== "string") throw new RangeError("não é texto");
    parseMonth(value);
  } catch {
    throw new RangeError(`${label} inválido: ${JSON.stringify(value)} (use AAAA-MM)`);
  }
}

/** Confere um "YYYY-MM-DD" e diz qual campo está errado, em português. */
export function assertDate(value: unknown, label: string): asserts value is string {
  try {
    if (typeof value !== "string") throw new RangeError("não é texto");
    parseDate(value);
  } catch {
    throw new RangeError(`${label} inválida: ${JSON.stringify(value)} (use AAAA-MM-DD)`);
  }
}

/** Confere mês e data de compra de cada lançamento, inclusive os de outros meses. */
export function assertEntryDates(
  entries: readonly { id: string; month: unknown; purchaseDate: unknown }[],
): void {
  for (const e of entries) {
    assertMonth(e.month, `mês do lançamento ${e.id}`);
    assertDate(e.purchaseDate, `data de compra do lançamento ${e.id}`);
  }
}

/** Soma (ou subtrai) meses de um "YYYY-MM". */
export function addMonths(month: string, n: number): string {
  const parsed = parseMonth(month);
  const index = parsed.year * 12 + (parsed.month - 1) + n;
  return format(Math.floor(index / 12), (index % 12) + 1);
}

function assertDay(day: number, label: string) {
  if (!Number.isInteger(day) || day < 1 || day > 31)
    throw new RangeError(`${label} inválido: ${day}`);
}

/** O vencimento cai no mês seguinte ao fechamento quando o dia dele não vem depois do fechamento. */
function dueOffset(closingDay: number, dueDay: number): number {
  return dueDay > closingDay ? 0 : 1;
}

/**
 * Mês em que a compra pesa (R9): o mês do vencimento da fatura em que ela entra.
 * Compra no dia do fechamento ou depois vai para a fatura seguinte. Se o dia de fechamento
 * não existe no mês (29 a 31 em mês curto), o fechamento é o último dia do mês.
 */
export function invoiceMonth(purchaseDate: string, closingDay: number, dueDay: number): string {
  assertDay(closingDay, "dia de fechamento");
  assertDay(dueDay, "dia de vencimento");
  const { year, month, day } = parseDate(purchaseDate);
  const closingThisMonth = Math.min(closingDay, daysInMonth(year, month));
  const closingMonth = addMonths(format(year, month), day >= closingThisMonth ? 1 : 0);
  return addMonths(closingMonth, dueOffset(closingDay, dueDay));
}

/**
 * Lançamentos antigos guardam `billing_date` como o 1º dia do mês de FECHAMENTO
 * (src/lib/billing-engine.ts). Converte para o mês do vencimento sem reescrever o banco.
 */
export function dueMonthFromBillingDate(
  billingDate: string,
  closingDay: number,
  dueDay: number,
): string {
  assertDay(closingDay, "dia de fechamento");
  assertDay(dueDay, "dia de vencimento");
  const { year, month } = parseDate(billingDate);
  return addMonths(format(year, month), dueOffset(closingDay, dueDay));
}
