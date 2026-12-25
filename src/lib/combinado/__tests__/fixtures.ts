// Dados de apoio dos testes do Combinado. Valores em centavos inteiros (R22).
// Base da seção 8 de docs/regras-do-combinado.md: Ana 6.000, Beto 4.000, proporcional,
// Contas fixas 3.500, Dia a dia 1.500, Futuro 1.000. Ana criou o espaço.
import type { Entry, Plan } from "@/lib/combinado";

export const ANA = "ana";
export const BETO = "beto";
export const MONTH = "2026-12";

export function basePlan(overrides: Partial<Plan> = {}): Plan {
  return {
    people: [ANA, BETO],
    incomes: { [ANA]: 600000, [BETO]: 400000 },
    fixed: 350000,
    daily: 150000,
    future: 100000,
    model: "proportional",
    activeSince: "2026-11-01",
    ...overrides,
  };
}

let seq = 0;

export function entry(fields: Partial<Entry> & Pick<Entry, "amount" | "part">): Entry {
  seq += 1;
  return {
    id: `e${seq}`,
    month: MONTH,
    purchaseDate: `${fields.month ?? MONTH}-10`,
    ...fields,
  };
}

export function personal(
  owner: string,
  amount: number,
  payer: string = owner,
  extra: Partial<Entry> = {},
): Entry {
  return entry({ part: "personal", owner, payer, amount, ...extra });
}

/**
 * Gera os gastos conjuntos do mês a partir dos totais reais de cada parte e de quanto cada
 * pessoa pagou (as tabelas da seção 8 dão só os totais). Preenche as partes na ordem
 * Contas fixas → Dia a dia, com os pagadores na ordem em que aparecem.
 */
export function jointEntries(
  totals: { fixed: number; daily: number },
  paidBy: Record<string, number>,
  month: string = MONTH,
): Entry[] {
  const buckets: { part: "fixed" | "daily"; left: number }[] = [
    { part: "fixed", left: totals.fixed },
    { part: "daily", left: totals.daily },
  ];
  const sumPaid = Object.values(paidBy).reduce((a, b) => a + b, 0);
  if (sumPaid !== totals.fixed + totals.daily) {
    throw new Error(
      `pagos (${sumPaid}) diferente do total conjunto (${totals.fixed + totals.daily})`,
    );
  }
  const result: Entry[] = [];
  for (const [payer, paid] of Object.entries(paidBy)) {
    let toPay = paid;
    for (const bucket of buckets) {
      if (toPay === 0) break;
      const amount = Math.min(bucket.left, toPay);
      if (amount === 0) continue;
      result.push(entry({ part: bucket.part, payer, amount, month }));
      bucket.left -= amount;
      toPay -= amount;
    }
  }
  return result;
}

/** Gerador pseudoaleatório com semente fixa (mulberry32), para os testes de propriedades. */
export function rng(seed: number) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (min: number, max: number) => min + Math.floor(next() * (max - min + 1)),
    pick: <T>(items: readonly T[]): T => items[Math.floor(next() * items.length)],
  };
}
