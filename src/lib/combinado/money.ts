// Centavos (R22): todo cálculo usa centavos inteiros. Multiplicações e divisões que podem
// passar de 2^53 são feitas em BigInt; nada de ponto flutuante para dinheiro.

/** Valor em centavos. Sempre um inteiro seguro (Number.isSafeInteger). */
export type Cents = number;
export type PersonId = string;

export function assertCents(value: unknown, label = "valor"): asserts value is Cents {
  if (typeof value !== "number" || !Number.isSafeInteger(value)) {
    throw new RangeError(`${label} precisa ser centavos inteiros, veio ${String(value)}`);
  }
}

export function assertNonNegativeCents(value: unknown, label = "valor"): asserts value is Cents {
  assertCents(value, label);
  if (value < 0) throw new RangeError(`${label} não pode ser negativo, veio ${value}`);
}

export function assertPair(
  people: readonly PersonId[],
): asserts people is readonly [PersonId, PersonId] {
  if (people.length !== 2 || !people[0] || !people[1] || people[0] === people[1]) {
    throw new RangeError("o casal precisa de duas pessoas diferentes");
  }
}

const floorDiv = (a: bigint, b: bigint) => {
  const q = a / b;
  return a % b !== 0n && a < 0n !== b < 0n ? q - 1n : q;
};

/** round(a × b ÷ den) para o inteiro mais próximo; empate (,5) para cima. den > 0. */
export function mulDivHalfUp(a: Cents, b: number, den: number): Cents {
  const n = BigInt(a) * BigInt(b);
  const d = BigInt(den);
  const result = floorDiv(2n * n + d, 2n * d);
  return Number(result);
}

/**
 * Divide um valor entre as duas pessoas na proporção dos pesos (R22).
 * `people[0]` é quem criou o espaço: a parte dele é arredondada (mais próximo, empate para
 * cima) e a outra pessoa fica com o restante. A soma das partes é sempre o valor original.
 */
export function splitByWeights(
  amount: Cents,
  people: readonly [PersonId, PersonId],
  weights: readonly [number, number],
): Record<PersonId, Cents> {
  assertCents(amount);
  assertPair(people);
  for (const w of weights) {
    if (!Number.isSafeInteger(w) || w < 0) throw new RangeError(`peso inválido: ${w}`);
  }
  const total = weights[0] + weights[1];
  if (total <= 0) throw new RangeError("os pesos não podem ser os dois zero");
  const creatorPart = mulDivHalfUp(amount, weights[0], total);
  return { [people[0]]: creatorPart, [people[1]]: amount - creatorPart };
}

/**
 * Parcelas (R22): as demais parcelas arredondam para baixo e a primeira leva o resto.
 * R$ 1.000 em 3x → 333,34 + 333,33 + 333,33. Valores negativos (estorno) são simétricos.
 */
export function splitInstallments(total: Cents, count: number): Cents[] {
  assertCents(total, "total");
  if (!Number.isSafeInteger(count) || count < 1)
    throw new RangeError(`número de parcelas inválido: ${count}`);
  const sign = total < 0 ? -1 : 1;
  const abs = Math.abs(total);
  const base = Math.floor(abs / count);
  const first = abs - base * (count - 1);
  return [first, ...Array<number>(count - 1).fill(base)].map((v) => (v === 0 ? 0 : sign * v));
}

/**
 * Converte reais (número ou texto com ponto decimal, como vem do Postgres `numeric`)
 * para centavos. Mais de duas casas: arredonda para o mais próximo, empate longe do zero.
 */
export function toCents(value: number | string): Cents {
  if (typeof value === "number" && !Number.isFinite(value))
    throw new RangeError(`valor inválido: ${value}`);
  const text = (typeof value === "number" ? String(value) : value).trim();
  const match = /^(-?)(\d+)(?:\.(\d*))?$/.exec(text);
  if (!match) throw new RangeError(`valor inválido: ${String(value)}`);
  const [, minus, int, frac = ""] = match;
  const digits = (frac + "000").slice(0, 3);
  let cents = BigInt(int) * 100n + BigInt(digits.slice(0, 2));
  if (Number(digits[2]) >= 5) cents += 1n;
  const result = Number(minus ? -cents : cents);
  if (!Number.isSafeInteger(result)) throw new RangeError(`valor grande demais: ${String(value)}`);
  return result === 0 ? 0 : result;
}
