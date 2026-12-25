// Dados dos gráficos da tela inicial. Só reorganiza os lançamentos que a tela já usa:
// nenhuma regra nova. O saldo é a mesma soma do "Saldo Total"; os gastos usam os mesmos
// tipos dos "Débitos" do mês.
import { endOfMonth, format, startOfMonth, subMonths } from "date-fns";
import { ptBR } from "date-fns/locale";

import { parseLocalDate } from "@/lib/dates";

type TxLike = { date: string; amount: number; type: string; category: string };

export type SeriesPoint = { key: string; label: string; value: number };
export type Slice = { label: string; value: number };

const EXPENSE_TYPES = new Set(["Débito", "Saída", "Crédito", "expense"]);

/**
 * Saldo acumulado no fim de cada um dos últimos `months` meses (o atual é o último).
 * O último ponto soma tudo, inclusive lançamentos datados em meses futuros, para
 * bater sempre com o "Saldo Total".
 */
export function balanceSeries(transactions: TxLike[], months: number, now: Date = new Date()): SeriesPoint[] {
  const valid = transactions
    .filter((tx) => tx && tx.date && Number.isFinite(tx.amount))
    .map((tx) => ({ time: parseLocalDate(tx.date).getTime(), amount: tx.amount }))
    .filter((tx) => !Number.isNaN(tx.time));

  return Array.from({ length: months }, (_, i) => {
    const month = subMonths(startOfMonth(now), months - 1 - i);
    const end = i === months - 1 ? Infinity : endOfMonth(month).getTime();
    const value = valid.reduce((acc, tx) => (tx.time <= end ? acc + tx.amount : acc), 0);
    return {
      key: format(month, "yyyy-MM"),
      label: format(month, "MMM", { locale: ptBR }).replace(".", ""),
      value: Math.round(value * 100) / 100,
    };
  });
}

/** Gastos do período por categoria, do maior para o menor; o que passa de `max` vira "Outras". */
export function expensesByCategory(transactions: TxLike[], from: Date, to: Date, max = 4): Slice[] {
  const start = startOfMonth(from).getTime();
  const end = endOfMonth(to).getTime();
  const totals = new Map<string, number>();
  for (const tx of transactions) {
    if (!tx?.date || !EXPENSE_TYPES.has(tx.type) || !Number.isFinite(tx.amount)) continue;
    const time = parseLocalDate(tx.date).getTime();
    if (time < start || time > end) continue;
    const label = tx.category || "Sem categoria";
    totals.set(label, (totals.get(label) ?? 0) + Math.abs(tx.amount));
  }
  const sorted = [...totals.entries()]
    .map(([label, value]) => ({ label, value: Math.round(value * 100) / 100 }))
    .filter((s) => s.value > 0)
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));
  if (sorted.length <= max + 1) return sorted;
  const rest = sorted.slice(max).reduce((acc, s) => acc + s.value, 0);
  return [...sorted.slice(0, max), { label: "Outras", value: Math.round(rest * 100) / 100 }];
}

const r = (n: number) => Math.round(n * 100) / 100;

/**
 * Curva suave que passa por todos os pontos sem criar picos que não existem
 * (interpolação monotônica de Fritsch–Carlson).
 */
export function smoothPath(points: Array<[number, number]>): string {
  const n = points.length;
  if (n < 2) return "";
  const dx: number[] = [];
  const slope: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx.push(points[i + 1][0] - points[i][0]);
    slope.push(dx[i] === 0 ? 0 : (points[i + 1][1] - points[i][1]) / dx[i]);
  }
  const tangent: number[] = [slope[0]];
  for (let i = 1; i < n - 1; i++) {
    tangent.push(slope[i - 1] * slope[i] <= 0 ? 0 : (slope[i - 1] + slope[i]) / 2);
  }
  tangent.push(slope[n - 2]);
  for (let i = 0; i < n - 1; i++) {
    if (slope[i] === 0) {
      tangent[i] = 0;
      tangent[i + 1] = 0;
      continue;
    }
    const a = tangent[i] / slope[i];
    const b = tangent[i + 1] / slope[i];
    const h = a * a + b * b;
    if (h > 9) {
      const t = 3 / Math.sqrt(h);
      tangent[i] = t * a * slope[i];
      tangent[i + 1] = t * b * slope[i];
    }
  }
  let d = `M${r(points[0][0])},${r(points[0][1])}`;
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = points[i];
    const [x1, y1] = points[i + 1];
    const h = dx[i] / 3;
    d += ` C${r(x0 + h)},${r(y0 + tangent[i] * h)} ${r(x1 - h)},${r(y1 - tangent[i + 1] * h)} ${r(x1)},${r(y1)}`;
  }
  return d;
}
