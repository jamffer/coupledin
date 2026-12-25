// Verificações da seção 8 de docs/regras-do-combinado.md e da seção 3 de
// docs/casos-de-teste-livre.md, rodadas sobre meses gerados com semente fixa.
import { describe, expect, it } from "vitest";
import {
  closeMonth,
  computeFreeNow,
  computePlan,
  type DivisionModel,
  type Entry,
  type Plan,
} from "@/lib/combinado";
import { ANA, BETO, MONTH, rng } from "./fixtures";

const MODELS: DivisionModel[] = ["proportional", "equal", "equal_leftover"];
const PEOPLE = [ANA, BETO] as const;

type Generated = {
  plan: Plan;
  entries: Entry[];
  contributions: Record<string, number>;
  transfers: { from: string; to: string; amount: number }[];
  carriedExcess: Record<string, number>;
};

function generate(seed: number): Generated {
  const r = rng(seed);
  for (;;) {
    const people: [string, string] = r.next() < 0.5 ? [ANA, BETO] : [BETO, ANA];
    const incomes = {
      [ANA]: r.int(0, 1_500_000),
      [BETO]: r.next() < 0.1 ? 0 : r.int(0, 1_500_000),
    };
    const total = incomes[ANA] + incomes[BETO];
    const plan: Plan = {
      people,
      incomes,
      fixed: r.int(0, Math.floor(total * 0.6)),
      daily: r.int(0, Math.floor(total * 0.3)),
      future: r.int(0, Math.floor(total * 0.2)),
      model: r.pick(MODELS),
      activeSince: "2026-11-01",
    };
    if (computePlan(plan).status !== "ok") continue;

    const entries: Entry[] = [];
    const count = r.int(0, 25);
    for (let i = 0; i < count; i++) {
      const part = r.pick(["fixed", "daily", "personal", "personal", "goal", "neutral"] as const);
      const refund = r.next() < 0.1;
      const amount = refund ? -r.int(1, 20000) : r.int(1, 400000);
      const month = r.next() < 0.15 ? "2027-01" : MONTH;
      entries.push({
        id: `g${seed}-${i}`,
        amount,
        part,
        owner: part === "personal" ? r.pick(PEOPLE) : undefined,
        payer: r.pick(PEOPLE),
        month,
        purchaseDate: `2026-12-${String(r.int(1, 28)).padStart(2, "0")}`,
      });
    }
    return {
      plan,
      entries,
      contributions: { [ANA]: r.int(0, plan.future), [BETO]: r.int(0, 20000) },
      transfers:
        r.next() < 0.3
          ? [{ from: r.pick(PEOPLE), to: ANA, amount: r.int(1, 50000) }].filter(
              (t) => t.from !== t.to,
            )
          : [],
      carriedExcess: { [ANA]: 0, [BETO]: r.next() < 0.3 ? r.int(1, 100000) : 0 },
    };
  }
}

const SEEDS = Array.from({ length: 300 }, (_, i) => i + 1);
const sum = (record: Record<string, number>) => Object.values(record).reduce((a, b) => a + b, 0);

describe("Verificações gerais (para qualquer mês)", () => {
  it("1 · contribuições somadas = Contas fixas + Dia a dia + Futuro do plano (inclusive com arredondamento)", () => {
    for (const seed of SEEDS) {
      const { plan } = generate(seed);
      const result = computePlan(plan);
      if (result.status !== "ok") throw new Error("gerador deveria dar plano ok");
      expect(sum(result.contribution)).toBe(plan.fixed + plan.daily + plan.future);
      expect(sum(result.free)).toBe(
        plan.incomes[ANA] + plan.incomes[BETO] - plan.fixed - plan.daily - plan.future,
      );
    }
  });

  it("2 · faltas somadas = Futuro do plano − aportes + sobras das partes + sobras dos livres", () => {
    for (const seed of SEEDS) {
      const g = generate(seed);
      const result = closeMonth({ ...g, month: MONTH });
      expect(result.toFuture).toBe(sum(result.missing));
      expect(result.toFuture).toBe(
        g.plan.future -
          sum(g.contributions) +
          result.partLeftover.fixed +
          result.partLeftover.daily +
          sum(result.leftover),
      );
    }
  });

  it("3 · quem não passou do livre e não trouxe excesso tem falta = renda que restou", () => {
    let checked = 0;
    for (const seed of SEEDS) {
      const g = generate(seed);
      const result = closeMonth({ ...g, month: MONTH });
      for (const person of PEOPLE) {
        if (result.finalFree[person] < 0 || g.carriedExcess[person] !== 0) continue;
        expect(result.missing[person]).toBe(g.plan.incomes[person] - result.paid[person]);
        checked += 1;
      }
    }
    expect(checked).toBeGreaterThan(100);
  });

  // Contraexemplos esperados da verificação 3 (Beto no E3 e no E3b) estão em month.test.ts.

  it("4 · os dois veem os mesmos valores: o resultado não depende da ordem dos lançamentos", () => {
    for (const seed of SEEDS.slice(0, 100)) {
      const g = generate(seed);
      const shuffled = [...g.entries].reverse();
      const a = closeMonth({ ...g, month: MONTH });
      const b = closeMonth({ ...g, entries: shuffled, month: MONTH });
      const norm = (x: typeof a) =>
        JSON.parse(
          JSON.stringify(x, (_k, v) =>
            Array.isArray(v) && v.every((i) => typeof i === "string") ? [...v].sort() : v,
          ),
        );
      expect(norm(b)).toEqual(norm(a));
      expect(closeMonth({ ...g, month: MONTH })).toEqual(a); // função pura: mesma entrada, mesma saída
    }
  });
});

describe("Propriedades extras (Especialista financeiro)", () => {
  it("um só lugar: Contas fixas + Dia a dia + pessoais + Futuro = soma dos gastos do mês", () => {
    for (const seed of SEEDS) {
      const g = generate(seed);
      const result = computeFreeNow({ plan: g.plan, entries: g.entries, month: MONTH });
      const expenses = g.entries.filter((e) => e.month === MONTH && e.part !== "neutral");
      const classified =
        result.parts.fixed.used +
        result.parts.daily.used +
        result.perPerson[ANA].personal +
        result.perPerson[BETO].personal +
        result.parts.goal.used;
      expect(classified).toBe(expenses.reduce((acc, e) => acc + e.amount, 0));
    }
  });

  it("fatura neutra: acrescentar o pagamento da fatura não muda nenhuma saída", () => {
    for (const seed of SEEDS.slice(0, 100)) {
      const g = generate(seed);
      const payment: Entry = {
        id: "fatura",
        amount: 123456,
        part: "neutral",
        payer: ANA,
        month: MONTH,
        purchaseDate: "2026-12-05",
      };
      const a = closeMonth({ ...g, month: MONTH });
      const b = closeMonth({ ...g, entries: [...g.entries, payment], month: MONTH });
      expect(b.finalFree).toEqual(a.finalFree);
      expect(b.due).toEqual(a.due);
      expect(b.paid).toEqual(a.paid);
      expect(b.missing).toEqual(a.missing);
    }
  });

  it("pagador não muda o livre: trocar pagadores muda só 'já saiu' e as faltas individuais", () => {
    for (const seed of SEEDS.slice(0, 100)) {
      const g = generate(seed);
      const swapped = g.entries.map((e) => ({ ...e, payer: e.payer === ANA ? BETO : ANA }));
      const a = closeMonth({ ...g, month: MONTH });
      const b = closeMonth({ ...g, entries: swapped, month: MONTH });
      expect(b.finalFree).toEqual(a.finalFree);
      expect(b.leftover).toEqual(a.leftover);
      expect(b.due).toEqual(a.due);
      expect(b.toFuture).toBe(a.toFuture);
    }
  });

  it("todos os números saem como centavos inteiros", () => {
    for (const seed of SEEDS.slice(0, 50)) {
      const result = closeMonth({ ...generate(seed), month: MONTH });
      JSON.stringify(result, (_k, v) => {
        if (typeof v === "number") expect(Number.isSafeInteger(v)).toBe(true);
        return v;
      });
    }
  });
});
