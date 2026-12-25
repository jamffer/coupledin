import { describe, expect, it } from "vitest";
import {
  addMonths,
  classifyMovement,
  closeMonth,
  computeFreeNow,
  invoiceMonth,
  settlementTransfers,
  splitInstallments,
  type Entry,
  type Plan,
} from "@/lib/combinado";
import { ANA, BETO, MONTH, basePlan, entry, jointEntries, personal } from "./fixtures";

const ab = (a: number, b: number) => ({ [ANA]: a, [BETO]: b });

type Scenario = {
  plan?: Plan;
  fixed: number;
  daily: number;
  personal: { [ANA]: number; [BETO]: number };
  paid: { [ANA]: number; [BETO]: number };
};

function scenarioEntries({ fixed, daily, personal: p, paid }: Scenario, month = MONTH): Entry[] {
  return [
    ...jointEntries({ fixed, daily }, paid, month),
    personal(ANA, p[ANA], ANA, { month }),
    personal(BETO, p[BETO], BETO, { month }),
  ];
}

// ───────────────────────── Exemplos da seção 8 (E1 a E7) ─────────────────────────

describe("E1 · mês com sobra", () => {
  const entries = scenarioEntries({
    fixed: 350000,
    daily: 140000,
    personal: ab(225000, 130000),
    paid: ab(340000, 150000),
  });
  const result = closeMonth({ plan: basePlan(), entries, month: MONTH });

  it("sobras, cabe, já saiu e faltas", () => {
    expect(result.finalFree).toEqual(ab(15000, 30000));
    expect(result.leftover).toEqual(ab(15000, 30000));
    expect(result.partLeftover).toEqual({ fixed: 0, daily: 10000 });
    expect(result.due).toEqual(ab(600000, 400000));
    expect(result.paid).toEqual(ab(565000, 280000));
    expect(result.missing).toEqual(ab(35000, 120000));
    expect(result.excessToNextMonth).toEqual(ab(0, 0));
  });

  it("Futuro recebe 1.550 = 1.000 do plano + 100 do Dia a dia + 150 + 300", () => {
    expect(result.toFuture).toBe(155000);
  });

  it("transferências: cada um manda a sua falta para o Futuro", () => {
    expect(settlementTransfers(result.missing, [ANA, BETO])).toEqual({
      status: "ok",
      transfers: [
        { from: ANA, to: "future", amount: 35000 },
        { from: BETO, to: "future", amount: 120000 },
      ],
    });
  });
});

describe("E2 · uma pessoa pagou quase tudo", () => {
  const entries = scenarioEntries({
    fixed: 350000,
    daily: 140000,
    personal: ab(225000, 130000),
    paid: ab(430000, 60000),
  });
  const result = closeMonth({ plan: basePlan(), entries, month: MONTH });

  it("livres iguais ao E1 (R8) e faltas −550 / 2.100", () => {
    expect(result.finalFree).toEqual(ab(15000, 30000));
    expect(result.paid).toEqual(ab(655000, 190000));
    expect(result.missing).toEqual(ab(-55000, 210000));
    expect(result.toFuture).toBe(155000);
  });

  it("Beto transfere 550 para Ana e 1.550 para o Futuro", () => {
    expect(settlementTransfers(result.missing, [ANA, BETO])).toEqual({
      status: "ok",
      transfers: [
        { from: BETO, to: ANA, amount: 55000 },
        { from: BETO, to: "future", amount: 155000 },
      ],
    });
  });
});

describe("E3 · estouro do Dia a dia e excesso pessoal", () => {
  const entries = scenarioEntries({
    fixed: 350000,
    daily: 170000,
    personal: ab(225000, 170000),
    paid: ab(340000, 180000),
  });
  const freeNow = computeFreeNow({ plan: basePlan(), entries, month: MONTH });
  const result = closeMonth({ plan: basePlan(), entries, month: MONTH });

  it("o estouro de 200 tira 120 de Ana e 80 de Beto", () => {
    expect(freeNow.overrun).toEqual({ fixed: 0, daily: 20000 });
    expect(freeNow.perPerson[ANA].overrunShare).toEqual({ fixed: 0, daily: 12000 });
    expect(freeNow.perPerson[BETO].overrunShare).toEqual({ fixed: 0, daily: 8000 });
  });

  it("Ana termina com 30; Beto com −180", () => {
    expect(freeNow.perPerson[ANA].freeNow).toBe(3000);
    expect(freeNow.perPerson[BETO].freeNow).toBe(-18000);
    expect(result.leftover).toEqual(ab(3000, 0));
    expect(result.excessToNextMonth).toEqual(ab(0, 18000));
  });

  it("faltas 350 e 680; Futuro recebe 1.030", () => {
    expect(result.due).toEqual(ab(600000, 418000));
    expect(result.paid).toEqual(ab(565000, 350000));
    expect(result.missing).toEqual(ab(35000, 68000));
    expect(result.toFuture).toBe(103000);
  });

  it("Beto começa o mês seguinte com 1.600 − 180 = 1.420", () => {
    const next = computeFreeNow({
      plan: basePlan(),
      entries: [],
      month: addMonths(MONTH, 1),
      carriedExcess: result.excessToNextMonth,
    });
    expect(next.perPerson[BETO]).toMatchObject({
      planFree: 160000,
      carried: 18000,
      freeNow: 142000,
    });
    expect(next.perPerson[ANA].freeNow).toBe(240000);
  });
});

describe("E3b · mês seguinte do Beto (repõe o excesso)", () => {
  const entries = scenarioEntries(
    { fixed: 350000, daily: 150000, personal: ab(240000, 142000), paid: ab(260000, 240000) },
    "2027-01",
  );
  const result = closeMonth({
    plan: basePlan(),
    entries,
    month: "2027-01",
    carriedExcess: ab(0, 18000),
  });

  it("o excesso trazido reduz o livre, mas não entra em 'cabe'", () => {
    expect(result.finalFree).toEqual(ab(0, 0));
    expect(result.due).toEqual(ab(600000, 382000));
    expect(result.missing).toEqual(ab(100000, 0));
    expect(result.toFuture).toBe(100000);
  });

  it("Beto fica com 180 da renda para repor o excesso", () => {
    expect(400000 - result.paid[BETO]).toBe(18000);
  });
});

describe("E3c · o mesmo E3 no primeiro mês (R21)", () => {
  const entries = scenarioEntries({
    fixed: 350000,
    daily: 170000,
    personal: ab(225000, 170000),
    paid: ab(340000, 180000),
  });
  const result = closeMonth({ plan: basePlan(), entries, month: MONTH, isFirstMonth: true });

  it("mesmos livres e faltas, mas sem excesso para o mês seguinte", () => {
    expect(result.finalFree).toEqual(ab(3000, -18000));
    expect(result.missing).toEqual(ab(35000, 68000));
    expect(result.excessToNextMonth).toEqual(ab(0, 0));
  });

  it("transferências só se os dois quiserem (padrão: não gerar)", () => {
    expect(result.generateTransfers).toBe(false);
    expect(closeMonth({ plan: basePlan(), entries, month: MONTH }).generateTransfers).toBe(true);
  });

  it("no primeiro mês o excesso trazido é ignorado", () => {
    const first = computeFreeNow({
      plan: basePlan(),
      entries: [],
      month: MONTH,
      carriedExcess: ab(0, 18000),
      isFirstMonth: true,
    });
    expect(first.perPerson[BETO]).toMatchObject({ carried: 0, freeNow: 160000 });
  });
});

describe("E4 · conta fixa mais cara", () => {
  const entries = scenarioEntries({
    fixed: 360000,
    daily: 150000,
    personal: ab(200000, 150000),
    paid: ab(360000, 150000),
  });
  const result = closeMonth({ plan: basePlan(), entries, month: MONTH });

  it("o excesso de 100 tira 60 de Ana e 40 de Beto; sobras 340 e 60; Futuro 1.400", () => {
    expect(result.freeNow.overrun).toEqual({ fixed: 10000, daily: 0 });
    expect(result.freeNow.perPerson[ANA].overrunShare.fixed).toBe(6000);
    expect(result.freeNow.perPerson[BETO].overrunShare.fixed).toBe(4000);
    expect(result.leftover).toEqual(ab(34000, 6000));
    expect(result.missing).toEqual(ab(40000, 100000));
    expect(result.toFuture).toBe(140000);
  });
});

describe("E5 · um pagou algo do outro", () => {
  const paidByAnaForBeto = personal(BETO, 20000, ANA);
  const entries = [
    ...jointEntries({ fixed: 350000, daily: 150000 }, ab(260000, 240000)),
    personal(ANA, 240000),
    personal(BETO, 140000),
    paidByAnaForBeto,
  ];
  const result = closeMonth({
    plan: basePlan(),
    entries,
    month: MONTH,
    contributions: ab(100000, 0),
  });

  it("o livre de Beto cai 200; o de Ana não muda", () => {
    const without = computeFreeNow({
      plan: basePlan(),
      entries: entries.filter((e) => e !== paidByAnaForBeto),
      month: MONTH,
    });
    const withIt = computeFreeNow({ plan: basePlan(), entries, month: MONTH });
    expect(without.perPerson[BETO].freeNow - withIt.perPerson[BETO].freeNow).toBe(20000);
    expect(without.perPerson[ANA].freeNow).toBe(withIt.perPerson[ANA].freeNow);
    expect(withIt.perPerson[BETO].personalEntryIds).toContain(paidByAnaForBeto.id);
  });

  it("no acerto, Beto transfere 200 para Ana e nada vai para o Futuro", () => {
    expect(result.finalFree).toEqual(ab(0, 0));
    expect(result.paid).toEqual(ab(620000, 380000));
    expect(result.missing).toEqual(ab(-20000, 20000));
    expect(result.toFuture).toBe(0);
    expect(settlementTransfers(result.missing, [ANA, BETO])).toEqual({
      status: "ok",
      transfers: [{ from: BETO, to: ANA, amount: 20000 }],
    });
  });
});

describe("E6 · mesma sobra com estouro do Dia a dia", () => {
  const plan = basePlan({ model: "equal_leftover" });

  it("o estouro tira 100 de cada, e ambos ficam com 1.900", () => {
    const entries = jointEntries({ fixed: 350000, daily: 170000 }, ab(350000, 170000));
    const result = computeFreeNow({ plan, entries, month: MONTH });
    expect(result.perPerson[ANA]).toMatchObject({
      planFree: 200000,
      overrunShare: { fixed: 0, daily: 10000 },
      freeNow: 190000,
    });
    expect(result.perPerson[BETO]).toMatchObject({
      planFree: 200000,
      overrunShare: { fixed: 0, daily: 10000 },
      freeNow: 190000,
    });
  });

  it("fechamento completo", () => {
    const entries = scenarioEntries({
      fixed: 350000,
      daily: 170000,
      personal: ab(150000, 180000),
      paid: ab(350000, 170000),
    });
    const result = closeMonth({ plan, entries, month: MONTH });
    expect(result.finalFree).toEqual(ab(40000, 10000));
    expect(result.due).toEqual(ab(600000, 400000));
    expect(result.paid).toEqual(ab(500000, 350000));
    expect(result.missing).toEqual(ab(100000, 50000));
    expect(result.toFuture).toBe(150000);
  });
});

describe("E7 · cartão (fecha 25, vence 05)", () => {
  // Ana compra 300 pessoal em 10/12/2026 no cartão: pesa em janeiro.
  const purchase = personal(ANA, 30000, ANA, {
    month: invoiceMonth("2026-12-10", 25, 5),
    purchaseDate: "2026-12-10",
  });

  it("em dezembro o livre de Ana não muda e a faixa mostra 300 já usados de janeiro", () => {
    const dec = computeFreeNow({ plan: basePlan(), entries: [purchase], month: "2026-12" });
    expect(dec.perPerson[ANA].freeNow).toBe(240000);
    expect(dec.nextInvoiceUsed).toEqual({
      month: "2027-01",
      total: 30000,
      couple: 0,
      perPerson: ab(30000, 0),
      entryIds: [purchase.id],
    });
  });

  it("em janeiro o livre de Ana cai 300 e os 300 entram em 'já saiu'", () => {
    const jan = closeMonth({ plan: basePlan(), entries: [purchase], month: "2027-01" });
    expect(jan.freeNow.perPerson[ANA].freeNow).toBe(210000);
    expect(jan.paid[ANA]).toBe(30000);
    expect(jan.freeNow.nextInvoiceUsed.total).toBe(0);
  });

  it("compra em 25/12 (dia do fechamento) pesa em fevereiro e não aparece na faixa de dezembro", () => {
    const late = personal(ANA, 10000, ANA, {
      month: invoiceMonth("2026-12-25", 25, 5),
      purchaseDate: "2026-12-25",
    });
    expect(late.month).toBe("2027-02");
    const dec = computeFreeNow({ plan: basePlan(), entries: [late], month: "2026-12" });
    expect(dec.perPerson[ANA].freeNow).toBe(240000);
    expect(dec.nextInvoiceUsed.total).toBe(0);
  });

  it("a faixa separa o que é do casal e o que é pessoal de cada um", () => {
    const joint = entry({
      part: "daily",
      amount: 8000,
      payer: BETO,
      month: "2027-01",
      purchaseDate: "2026-12-20",
    });
    const dec = computeFreeNow({ plan: basePlan(), entries: [purchase, joint], month: "2026-12" });
    expect(dec.nextInvoiceUsed).toMatchObject({
      total: 38000,
      couple: 8000,
      perPerson: ab(30000, 0),
    });
    expect(dec.parts.daily.used).toBe(0);
  });

  it("pagar a fatura em 05/01 não muda nenhum livre, cabe ou falta (R10)", () => {
    const classification = classifyMovement({ kind: "invoice_payment", invoiceInApp: true });
    expect(classification).toEqual({ kind: "entry", part: "neutral" });
    const payment = entry({
      part: "neutral",
      amount: 30000,
      payer: ANA,
      month: "2027-01",
      purchaseDate: "2027-01-05",
    });
    const before = closeMonth({ plan: basePlan(), entries: [purchase], month: "2027-01" });
    const after = closeMonth({ plan: basePlan(), entries: [purchase, payment], month: "2027-01" });
    expect(after.finalFree).toEqual(before.finalFree);
    expect(after.due).toEqual(before.due);
    expect(after.missing).toEqual(before.missing);
  });

  it("parcelado: 1.000 em 3x a partir dessa compra → jan 333,34, fev e mar 333,33", () => {
    const first = invoiceMonth("2026-12-10", 25, 5);
    const parcels = splitInstallments(100000, 3).map((amount, i) =>
      personal(ANA, amount, ANA, {
        month: addMonths(first, i),
        purchaseDate: "2026-12-10",
        installment: { index: i + 1, count: 3, label: "Notebook" },
      }),
    );
    const freeIn = (month: string) =>
      computeFreeNow({ plan: basePlan(), entries: parcels, month }).perPerson[ANA].freeNow;
    expect(freeIn("2026-12")).toBe(240000);
    expect(freeIn("2027-01")).toBe(240000 - 33334);
    expect(freeIn("2027-02")).toBe(240000 - 33333);
    expect(freeIn("2027-03")).toBe(240000 - 33333);
  });
});

// ───────────────────────── Casos de borda (docs/casos-de-teste-livre.md) ─────────────────────────

describe("B-R6-11 · acerto com contribuição negativa", () => {
  const plan = basePlan({
    incomes: ab(600000, 0),
    model: "equal_leftover",
    fixed: 300000,
    daily: 100000,
    future: 100000,
  });
  const entries = scenarioEntries({
    fixed: 300000,
    daily: 100000,
    personal: ab(50000, 50000),
    paid: ab(400000, 0),
  });
  const result = closeMonth({ plan, entries, month: MONTH, contributions: ab(100000, 0) });

  it("Ana transfere 500 para Beto e nada vai para o Futuro", () => {
    expect(result.due).toEqual(ab(600000, 0));
    expect(result.paid).toEqual(ab(550000, 50000));
    expect(result.missing).toEqual(ab(50000, -50000));
    expect(result.toFuture).toBe(0);
    expect(settlementTransfers(result.missing, [ANA, BETO])).toEqual({
      status: "ok",
      transfers: [{ from: ANA, to: BETO, amount: 50000 }],
    });
  });
});

describe("Mesma sobra com estouro nas Contas fixas", () => {
  const ms = basePlan({ model: "equal_leftover" });

  it("B-MS-1: estouro de 100 nas Contas fixas → 50 de cada", () => {
    const entries = scenarioEntries({
      fixed: 360000,
      daily: 150000,
      personal: ab(150000, 180000),
      paid: ab(360000, 150000),
    });
    const result = closeMonth({ plan: ms, entries, month: MONTH });
    expect(result.freeNow.perPerson[ANA].overrunShare.fixed).toBe(5000);
    expect(result.freeNow.perPerson[BETO].overrunShare.fixed).toBe(5000);
    expect(result.finalFree).toEqual(ab(45000, 15000));
    expect(result.due).toEqual(ab(600000, 400000));
    expect(result.paid).toEqual(ab(510000, 330000));
    expect(result.missing).toEqual(ab(90000, 70000));
    expect(result.toFuture).toBe(160000);
  });

  it.each([
    {
      id: "B-MS-2",
      people: [ANA, BETO] as [string, string],
      share: ab(1, 0),
      free: ab(199999, 200000),
    },
    {
      id: "B-MS-3",
      people: [BETO, ANA] as [string, string],
      share: ab(0, 1),
      free: ab(200000, 199999),
    },
  ])("$id: estouro de 1 centavo fica com quem criou o espaço", ({ people, share, free }) => {
    const entries = jointEntries({ fixed: 350001, daily: 150000 }, ab(350001, 150000));
    const result = computeFreeNow({
      plan: basePlan({ model: "equal_leftover", people }),
      entries,
      month: MONTH,
    });
    expect(result.perPerson[ANA].overrunShare.fixed).toBe(share[ANA]);
    expect(result.perPerson[BETO].overrunShare.fixed).toBe(share[BETO]);
    expect(result.perPerson[ANA].freeNow).toBe(free[ANA]);
    expect(result.perPerson[BETO].freeNow).toBe(free[BETO]);
  });

  it("B-MS-4: a sobra do Dia a dia não cobre o estouro das Contas fixas (R14)", () => {
    const entries = scenarioEntries({
      fixed: 360000,
      daily: 140000,
      personal: ab(150000, 180000),
      paid: ab(360000, 140000),
    });
    const result = closeMonth({ plan: ms, entries, month: MONTH });
    expect(result.freeNow.overrun).toEqual({ fixed: 10000, daily: 0 });
    expect(result.partLeftover).toEqual({ fixed: 0, daily: 10000 });
    expect(result.finalFree).toEqual(ab(45000, 15000));
    expect(result.missing).toEqual(ab(90000, 80000));
    expect(result.toFuture).toBe(170000);
  });

  it("B-PROP-4: o mesmo, proporcional", () => {
    const entries = scenarioEntries({
      fixed: 360000,
      daily: 140000,
      personal: ab(200000, 150000),
      paid: ab(360000, 140000),
    });
    const result = closeMonth({ plan: basePlan(), entries, month: MONTH });
    expect(result.freeNow.perPerson[ANA].overrunShare).toEqual({ fixed: 6000, daily: 0 });
    expect(result.freeNow.perPerson[BETO].overrunShare).toEqual({ fixed: 4000, daily: 0 });
    expect(result.finalFree).toEqual(ab(34000, 6000));
    expect(result.missing).toEqual(ab(40000, 110000));
    expect(result.toFuture).toBe(150000);
  });
});

describe("B-PEND · pendência soma à falta do acerto seguinte (R18)", () => {
  it("E3: Beto paga só 500 dos 680 → 180 entram na falta do mês seguinte", () => {
    const e3 = scenarioEntries({
      fixed: 350000,
      daily: 170000,
      personal: ab(225000, 170000),
      paid: ab(340000, 180000),
    });
    const dec = closeMonth({ plan: basePlan(), entries: e3, month: MONTH });
    const pending = { [ANA]: 0, [BETO]: dec.missing[BETO] - 50000 };
    expect(pending[BETO]).toBe(18000);

    const e3b = scenarioEntries(
      { fixed: 350000, daily: 150000, personal: ab(240000, 142000), paid: ab(260000, 240000) },
      "2027-01",
    );
    const jan = closeMonth({
      plan: basePlan(),
      entries: e3b,
      month: "2027-01",
      carriedExcess: dec.excessToNextMonth,
      previousPending: pending,
    });
    expect(jan.missing).toEqual(ab(100000, 18000));
    expect(jan.toFuture).toBe(118000);
  });
});

describe("B-EXC-2 · excesso maior que o livre do mês seguinte continua (R17)", () => {
  it("livre 1.600, excesso trazido 2.000, gasta 100 → −400 no dia 1, −500 no fim, 500 seguem", () => {
    const day1 = computeFreeNow({
      plan: basePlan(),
      entries: [],
      month: MONTH,
      carriedExcess: ab(0, 200000),
    });
    expect(day1.perPerson[BETO].freeNow).toBe(-40000);
    const result = closeMonth({
      plan: basePlan(),
      entries: [personal(BETO, 10000)],
      month: MONTH,
      carriedExcess: ab(0, 200000),
    });
    expect(result.finalFree[BETO]).toBe(-50000);
    expect(result.excessToNextMonth).toEqual(ab(0, 50000));
  });
});

describe("B-ESTORNO · estorno de gasto pessoal no mesmo mês (R11)", () => {
  it("reduz o gasto pessoal de Ana e não vira renda", () => {
    const base = scenarioEntries({
      fixed: 350000,
      daily: 140000,
      personal: ab(225000, 130000),
      paid: ab(340000, 150000),
    });
    const refund = personal(ANA, -5000);
    const result = closeMonth({ plan: basePlan(), entries: [...base, refund], month: MONTH });
    expect(result.freeNow.perPerson[ANA].personal).toBe(220000);
    expect(result.finalFree[ANA]).toBe(20000);
    expect(result.due[ANA]).toBe(600000); // renda não muda
    expect(result.toFuture).toBe(160000);
  });
});

describe("B-FUT-1 e B-FUT-2 · Futuro (R12)", () => {
  const base = scenarioEntries({
    fixed: 350000,
    daily: 140000,
    personal: ab(225000, 130000),
    paid: ab(340000, 150000),
  });
  const e1 = closeMonth({ plan: basePlan(), entries: base, month: MONTH });

  it("B-FUT-1: gasto pago com a meta não mexe no Dia a dia, nos livres nem no acerto", () => {
    const trip = entry({ part: "goal", amount: 50000, payer: ANA });
    const result = closeMonth({ plan: basePlan(), entries: [...base, trip], month: MONTH });
    expect(result.freeNow.parts.daily.used).toBe(140000);
    expect(result.freeNow.parts.goal).toEqual({ used: 50000, entryIds: [trip.id] });
    expect(result.finalFree).toEqual(e1.finalFree);
    expect(result.paid).toEqual(e1.paid); // o reembolso a Ana é fora do acerto
    expect(result.missing).toEqual(e1.missing);
  });

  it("B-FUT-2: rendimento não é lançamento do mês e não muda nada", () => {
    expect(classifyMovement({ kind: "investment_yield" })).toEqual({ kind: "ignore" });
  });

  it("aporte não é gasto: entra em 'já saiu' e reduz o que falta para o Futuro", () => {
    const result = closeMonth({
      plan: basePlan(),
      entries: base,
      month: MONTH,
      contributions: ab(100000, 0),
    });
    expect(result.finalFree).toEqual(e1.finalFree);
    expect(result.freeNow.parts.future).toEqual({ planned: 100000, contributed: 100000 });
    expect(result.toFuture).toBe(55000);
  });
});

describe("B-PAGADOR · trocar o pagador não muda livres (R8)", () => {
  it("só as faltas individuais mudam; a soma fica igual", () => {
    const entries = scenarioEntries({
      fixed: 350000,
      daily: 140000,
      personal: ab(225000, 130000),
      paid: ab(340000, 150000),
    });
    const swapped = entries.map((e, i) => (i === 0 ? { ...e, payer: BETO } : e));
    const a = closeMonth({ plan: basePlan(), entries, month: MONTH });
    const b = closeMonth({ plan: basePlan(), entries: swapped, month: MONTH });
    expect(b.finalFree).toEqual(a.finalFree);
    expect(b.leftover).toEqual(a.leftover);
    expect(b.toFuture).toBe(a.toFuture);
    expect(b.missing).not.toEqual(a.missing);
    expect(b.missing[ANA] + b.missing[BETO]).toBe(a.missing[ANA] + a.missing[BETO]);
  });
});

describe("Transferências entre parceiros (R10 → R18)", () => {
  it("transferência enviada conta em 'já saiu'; recebida desconta", () => {
    const entries = scenarioEntries({
      fixed: 350000,
      daily: 140000,
      personal: ab(225000, 130000),
      paid: ab(340000, 150000),
    });
    const result = closeMonth({
      plan: basePlan(),
      entries,
      month: MONTH,
      transfers: [{ from: BETO, to: ANA, amount: 10000 }],
    });
    expect(result.paid).toEqual(ab(565000 - 10000, 280000 + 10000));
    expect(result.toFuture).toBe(155000);
  });

  it("soma das faltas negativa → Revisar, sem inventar transferência", () => {
    expect(settlementTransfers(ab(-100, 50), [ANA, BETO])).toEqual({
      status: "review",
      total: -50,
    });
    expect(settlementTransfers(ab(0, 0), [ANA, BETO])).toEqual({ status: "ok", transfers: [] });
  });

  it("recusa transferência de ou para alguém de fora do casal", () => {
    expect(() =>
      closeMonth({
        plan: basePlan(),
        entries: [],
        month: MONTH,
        transfers: [{ from: "carla", to: ANA, amount: 100 }],
      }),
    ).toThrow(RangeError);
  });

  it("recusa fechar o mês com gasto sem pagador", () => {
    expect(() =>
      closeMonth({
        plan: basePlan(),
        entries: [entry({ part: "daily", amount: 100 })],
        month: MONTH,
      }),
    ).toThrow(RangeError);
  });
});

// ───────────────────────── R13 e R14 ─────────────────────────

describe("R13 · livre agora", () => {
  it("parcelas e assinaturas pessoais do mês já descontam no dia 1", () => {
    const subscription = personal(BETO, 3990, BETO, { purchaseDate: "2026-12-01" });
    const result = computeFreeNow({ plan: basePlan(), entries: [subscription], month: MONTH });
    expect(result.perPerson[BETO]).toMatchObject({
      personal: 3990,
      freeNow: 160000 - 3990,
      personalEntryIds: [subscription.id],
    });
  });

  it("carriedExcess reduz o livre de quem trouxe excesso", () => {
    const result = computeFreeNow({
      plan: basePlan(),
      entries: [],
      month: MONTH,
      carriedExcess: ab(0, 18000),
    });
    expect(result.perPerson[BETO]).toMatchObject({ carried: 18000, freeNow: 142000 });
    expect(result.perPerson[ANA]).toMatchObject({ carried: 0, freeNow: 240000 });
  });

  it("recusa excesso trazido negativo ou de alguém de fora", () => {
    expect(() =>
      computeFreeNow({ plan: basePlan(), entries: [], month: MONTH, carriedExcess: ab(0, -1) }),
    ).toThrow(RangeError);
    expect(() =>
      computeFreeNow({
        plan: basePlan(),
        entries: [],
        month: MONTH,
        carriedExcess: { carla: 100 } as never,
      }),
    ).toThrow(RangeError);
  });

  it("sem renda não há plano para calcular", () => {
    expect(() =>
      computeFreeNow({ plan: basePlan({ incomes: ab(0, 0) }), entries: [], month: MONTH }),
    ).toThrow(RangeError);
  });

  it("B-R22-14: vale o valor que a fatura trouxe na parcela", () => {
    const parcel = personal(ANA, 33335, ANA, {
      installment: { index: 1, count: 3, label: "Fone" },
    });
    expect(
      computeFreeNow({ plan: basePlan(), entries: [parcel], month: MONTH }).perPerson[ANA].freeNow,
    ).toBe(240000 - 33335);
  });

  it("'Combinado do casal' mostra previsto e usado de cada parte com os lançamentos", () => {
    const entries = jointEntries({ fixed: 300000, daily: 160000 }, ab(300000, 160000));
    const result = computeFreeNow({ plan: basePlan(), entries, month: MONTH });
    expect(result.parts.fixed).toMatchObject({ planned: 350000, used: 300000 });
    expect(result.parts.daily).toMatchObject({ planned: 150000, used: 160000 });
    expect([...result.parts.fixed.entryIds, ...result.parts.daily.entryIds].sort()).toEqual(
      entries.map((e) => e.id).sort(),
    );
  });
});

describe("R14 · estouros avaliados em separado", () => {
  it("sobra de 400 nas Contas fixas não compensa estouro de 100 no Dia a dia", () => {
    const entries = jointEntries({ fixed: 310000, daily: 160000 }, ab(310000, 160000));
    const result = computeFreeNow({ plan: basePlan(), entries, month: MONTH });
    expect(result.overrun).toEqual({ fixed: 0, daily: 10000 });
    expect(result.perPerson[ANA].freeNow).toBe(240000 - 6000);
    expect(result.perPerson[BETO].freeNow).toBe(160000 - 4000);
  });

  it("estorno no Dia a dia reduz o estouro", () => {
    const entries = [
      ...jointEntries({ fixed: 350000, daily: 170000 }, ab(350000, 170000)),
      entry({ part: "daily", amount: -15000, payer: BETO }),
    ];
    expect(computeFreeNow({ plan: basePlan(), entries, month: MONTH }).overrun.daily).toBe(5000);
  });
});

describe("R14 (decisão 2) · compra conjunta parcelada fora do plano", () => {
  // Sofá de 3.000 em 10x, comprado em 20/11/2026, depois do aceite (activeSince 01/11/2026).
  const sofa = splitInstallments(300000, 10).map((amount, i) =>
    entry({
      part: "fixed",
      amount,
      payer: ANA,
      month: addMonths("2026-12", i),
      purchaseDate: "2026-11-20",
      installment: { index: i + 1, count: 10, label: "Sofá" },
    }),
  );
  const fixedBills = (month: string) =>
    entry({ part: "fixed", amount: 350000, payer: BETO, month });

  it("mês da 1ª parcela: estouro de 300 nas Contas fixas, 180 de Ana e 120 de Beto", () => {
    const result = computeFreeNow({
      plan: basePlan(),
      entries: [...sofa, fixedBills("2026-12")],
      month: "2026-12",
    });
    expect(result.plannedFixed.total).toBe(350000);
    expect(result.overrun.fixed).toBe(30000);
    expect(result.perPerson[ANA].overrunShare.fixed).toBe(18000);
    expect(result.perPerson[BETO].overrunShare.fixed).toBe(12000);
  });

  it("mês da 2ª: Contas fixas do plano 3.800, livre do plano 2.220 e 1.480, sem estouro", () => {
    const result = computeFreeNow({
      plan: basePlan(),
      entries: [...sofa, fixedBills("2027-01")],
      month: "2027-01",
    });
    expect(result.plannedFixed).toEqual({
      base: 350000,
      total: 380000,
      autoInstallments: [
        { entryId: sofa[1].id, label: "Sofá", index: 2, count: 10, amount: 30000 },
      ],
    });
    expect(result.parts.fixed.planned).toBe(380000);
    expect(result.overrun.fixed).toBe(0);
    expect(result.perPerson[ANA]).toMatchObject({ planFree: 222000, freeNow: 222000 });
    expect(result.perPerson[BETO]).toMatchObject({ planFree: 148000, freeNow: 148000 });
    expect(result.warnings).toEqual([]);
  });

  it("parcelado comprado antes do aceite não entra no plano: a parcela é estouro", () => {
    const old = { ...sofa[1], purchaseDate: "2026-10-15" };
    const result = computeFreeNow({
      plan: basePlan(),
      entries: [old, fixedBills("2027-01")],
      month: "2027-01",
    });
    expect(result.plannedFixed.total).toBe(350000);
    expect(result.overrun.fixed).toBe(30000);
  });

  it("parcelas que fazem o plano não fechar geram aviso, sem esconder o número", () => {
    const tight = basePlan({ future: 500000 }); // partes = renda
    const result = computeFreeNow({
      plan: tight,
      entries: [sofa[1], fixedBills("2027-01")],
      month: "2027-01",
    });
    expect(result.warnings).toEqual(["plan_short"]);
    expect(result.perPerson[ANA].planFree + result.perPerson[BETO].planFree).toBe(-30000);
  });

  it("no meio a meio, parcela automática que deixa um livre negativo gera aviso", () => {
    const equal = basePlan({ model: "equal", incomes: ab(600000, 300000) }); // Beto começa com 0
    const result = computeFreeNow({
      plan: equal,
      entries: [sofa[1], fixedBills("2027-01")],
      month: "2027-01",
    });
    expect(result.warnings).toEqual(["negative_plan_free"]);
    expect(result.perPerson[BETO].planFree).toBe(-15000);
  });
});
