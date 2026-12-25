import { describe, expect, it } from "vitest";

import { contributionsByPerson, transactionsToEntries, type TransactionRow } from "../from-rows";

const base: TransactionRow = {
  id: "t1",
  amount: -100.5,
  type: "Débito",
  part: "daily",
  owner_id: null,
  responsible_id: "a",
  date: "2026-12-10",
  billing_date: "2026-12-01",
  card_id: null,
  description: "Mercado",
  installment_index: null,
  installment_count: null,
};

describe("transactionsToEntries", () => {
  it("gasto vira centavos positivos no mês da compra, com quem pagou", () => {
    const { entries, review } = transactionsToEntries([base], []);
    expect(review).toEqual([]);
    expect(entries).toEqual([
      { id: "t1", amount: 10050, part: "daily", payer: "a", month: "2026-12", purchaseDate: "2026-12-10" },
    ]);
  });

  it("estorno (valor positivo) fica negativo na mesma parte (R11)", () => {
    const { entries } = transactionsToEntries([{ ...base, amount: 30, type: "Entrada" }], []);
    expect(entries[0].amount).toBe(-3000);
  });

  it("cartão pesa no mês do vencimento (R9)", () => {
    // fecha dia 5, vence dia 15: billing_date (mês de fechamento) dezembro → vence em dezembro;
    // fecha dia 25, vence dia 5: fatura que fecha em dezembro vence em janeiro.
    const card = { id: "k1", closing_day: 25, due_day: 5 };
    const { entries } = transactionsToEntries(
      [{ ...base, type: "Crédito", card_id: "k1", billing_date: "2026-12-01" }],
      [card],
    );
    expect(entries[0].month).toBe("2027-01");
  });

  it("cartão sem dias de fechamento e vencimento usa o mês de billing_date", () => {
    const { entries } = transactionsToEntries(
      [{ ...base, type: "Crédito", card_id: "k2", billing_date: "2027-01-01" }],
      [{ id: "k2", closing_day: null, due_day: null }],
    );
    expect(entries[0].month).toBe("2027-01");
  });

  it("parcela leva índice, total e o nome sem o sufixo", () => {
    const { entries } = transactionsToEntries(
      [{ ...base, part: "fixed", description: "Sofá (2/10)", installment_index: 2, installment_count: 10 }],
      [],
    );
    expect(entries[0].installment).toEqual({ index: 2, count: 10, label: "Sofá" });
  });

  it("pessoal leva o dono", () => {
    const { entries } = transactionsToEntries([{ ...base, part: "personal", owner_id: "b" }], []);
    expect(entries[0]).toMatchObject({ part: "personal", owner: "b" });
  });

  it("sem parte vai para Revisar em vez de entrar no cálculo", () => {
    const { entries, review } = transactionsToEntries([{ ...base, part: null }], []);
    expect(entries).toEqual([]);
    expect(review).toEqual(["t1"]);
  });

  it("diz o mês de cada item de Revisar quando dá para saber", () => {
    const card = { id: "k1", closing_day: 25, due_day: 5 };
    const { reviewMonths } = transactionsToEntries(
      [
        { ...base, part: null },
        { ...base, id: "t2", part: null, card_id: "k1", type: "Crédito" },
        { ...base, id: "t3", date: "" },
      ],
      [card],
    );
    expect(reviewMonths).toEqual({ t1: "2026-12", t2: "2027-01", t3: null });
  });

  it("valor inválido vai para Revisar e não derruba a tela", () => {
    const { entries, review } = transactionsToEntries(
      [{ ...base, amount: Number.NaN }, { ...base, id: "t2", date: "" }],
      [],
    );
    expect(entries).toEqual([]);
    expect(review).toEqual(["t1", "t2"]);
  });
});

describe("contributionsByPerson", () => {
  it("soma os aportes do mês por pessoa e ignora quem não é do casal", () => {
    const rows = [
      { contributor_id: "a", amount: 100, date: "2026-12-03" },
      { contributor_id: "a", amount: 0.1, date: "2026-12-20" },
      { contributor_id: "b", amount: 50, date: "2026-11-30" },
      { contributor_id: "x", amount: 999, date: "2026-12-05" },
      { contributor_id: null, amount: 999, date: "2026-12-05" },
    ];
    expect(contributionsByPerson(rows, "2026-12", ["a", "b"])).toEqual({ a: 10010, b: 0 });
  });
});
