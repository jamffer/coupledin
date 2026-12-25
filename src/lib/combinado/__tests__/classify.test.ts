import { describe, expect, it } from "vitest";
import { classifyMovement, summarizeMonth } from "@/lib/combinado";
import { ANA, BETO, MONTH, entry, personal } from "./fixtures";

const PEOPLE = [ANA, BETO] as const;

describe("R7 · do casal ou seu?", () => {
  it.each([
    [
      "do casal, com valor esperado todo mês",
      { kind: "expense", scope: "couple", expectedMonthly: true },
      "fixed",
    ],
    ["do casal, parcelado", { kind: "expense", scope: "couple", installments: 10 }, "fixed"],
    ["do casal, qualquer outro", { kind: "expense", scope: "couple" }, "daily"],
    ["do casal, à vista (1x)", { kind: "expense", scope: "couple", installments: 1 }, "daily"],
    ["pessoal", { kind: "expense", scope: "personal" }, "personal"],
    [
      "pessoal parcelado continua pessoal",
      { kind: "expense", scope: "personal", installments: 3 },
      "personal",
    ],
    [
      "pago com dinheiro de uma meta (R12)",
      { kind: "expense", scope: "couple", paidWithGoal: true },
      "goal",
    ],
    [
      "juros, multa e IOF são gasto de quem é a fatura",
      { kind: "expense", scope: "personal" },
      "personal",
    ],
  ] as const)("%s → %s", (_label, movement, part) => {
    expect(classifyMovement(movement)).toEqual({ kind: "entry", part });
  });

  it("gasto sem resposta a 'do casal ou seu?' vai para Revisar", () => {
    expect(classifyMovement({ kind: "expense" })).toEqual({
      kind: "review",
      reason: "missing_scope",
    });
  });
});

describe("R10 e R12 · o que não é gasto", () => {
  it.each([
    [
      "pagamento de fatura de cartão do app → neutro",
      { kind: "invoice_payment", invoiceInApp: true },
      { kind: "entry", part: "neutral" },
    ],
    [
      "transferência entre contas próprias → neutra",
      { kind: "own_transfer" },
      { kind: "entry", part: "neutral" },
    ],
    [
      "transferência entre os parceiros → acerto",
      { kind: "partner_transfer" },
      { kind: "transfer" },
    ],
    [
      "aplicação em investimento → aporte no Futuro",
      { kind: "investment" },
      { kind: "contribution" },
    ],
    [
      "rendimento de investimento → não altera nada (B-FUT-2)",
      { kind: "investment_yield" },
      { kind: "ignore" },
    ],
    [
      "fatura de cartão que não está no app → Revisar",
      { kind: "invoice_payment", invoiceInApp: false },
      { kind: "review", reason: "invoice_not_in_app" },
    ],
  ] as const)("%s", (_label, movement, expected) => {
    expect(classifyMovement(movement)).toEqual(expected);
  });
});

describe("R11 · estorno", () => {
  it("entra na mesma parte do gasto original (não é renda)", () => {
    expect(classifyMovement({ kind: "refund", originalPart: "daily" })).toEqual({
      kind: "entry",
      part: "daily",
    });
    expect(classifyMovement({ kind: "refund", originalPart: "personal" })).toEqual({
      kind: "entry",
      part: "personal",
    });
  });

  it("estorno sem o gasto original vai para Revisar", () => {
    expect(classifyMovement({ kind: "refund" })).toEqual({
      kind: "review",
      reason: "refund_without_original",
    });
  });
});

describe("summarizeMonth · cada gasto entra em um único lugar, uma única vez", () => {
  const entries = [
    entry({ part: "fixed", amount: 350000, payer: ANA }),
    entry({ part: "daily", amount: 100000, payer: BETO }),
    entry({ part: "daily", amount: -2000, payer: BETO }), // estorno no Dia a dia (R11)
    personal(ANA, 50000),
    personal(BETO, 20000, ANA), // Ana pagou algo de Beto (R8)
    personal(ANA, -5000), // estorno pessoal (R11)
    entry({ part: "goal", amount: 50000, payer: ANA }), // viagem paga com a meta (R12)
    entry({ part: "neutral", amount: 400000, payer: ANA }), // pagamento da fatura (R10)
    entry({ part: "daily", amount: 99999, payer: ANA, month: "2027-01" }), // outro mês
  ];
  const summary = summarizeMonth(entries, MONTH, PEOPLE);

  it("soma cada parte, com o estorno reduzindo o gasto na mesma parte", () => {
    expect(summary.fixed.used).toBe(350000);
    expect(summary.daily.used).toBe(98000);
    expect(summary.personal[ANA].used).toBe(45000);
    expect(summary.personal[BETO].used).toBe(20000);
    expect(summary.goal.used).toBe(50000);
  });

  it("R8: gasto pessoal pesa no dono; quem pagou só aparece em paidBy", () => {
    expect(summary.paidBy[ANA]).toBe(350000 + 50000 + 20000 - 5000);
    expect(summary.paidBy[BETO]).toBe(98000);
  });

  it("R10/R12: pagamento de fatura e gasto com meta não entram em paidBy", () => {
    expect(summary.paidBy[ANA] + summary.paidBy[BETO]).toBe(
      summary.fixed.used +
        summary.daily.used +
        summary.personal[ANA].used +
        summary.personal[BETO].used,
    );
    expect(summary.neutral.entryIds).toHaveLength(1);
  });

  it("guarda os ids de cada número (para o 'De onde veio') sem repetir nenhum", () => {
    const ids = [
      ...summary.fixed.entryIds,
      ...summary.daily.entryIds,
      ...summary.personal[ANA].entryIds,
      ...summary.personal[BETO].entryIds,
      ...summary.goal.entryIds,
      ...summary.neutral.entryIds,
    ];
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toHaveLength(entries.length - 1); // só o lançamento de janeiro fica de fora
  });

  it.each([
    ["gasto pessoal sem dono", personal(undefined as unknown as string, 100)],
    ["dono de outro casal", personal("carla", 100)],
    ["pagador de outro casal", entry({ part: "daily", amount: 100, payer: "carla" })],
    ["valor com centavo quebrado", entry({ part: "daily", amount: 10.5, payer: ANA })],
    ["valor NaN", entry({ part: "daily", amount: Number.NaN, payer: ANA })],
  ])("recusa %s", (_label, bad) => {
    expect(() => summarizeMonth([bad], MONTH, PEOPLE)).toThrow(RangeError);
  });

  it("recusa id repetido (o mesmo lançamento contaria duas vezes)", () => {
    const e = entry({ part: "daily", amount: 100, payer: ANA });
    expect(() => summarizeMonth([e, { ...e }], MONTH, PEOPLE)).toThrow(RangeError);
  });
});
