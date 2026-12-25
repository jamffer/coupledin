import { describe, it, expect } from "vitest";
import { parseLocalDate, monthKey } from "@/lib/dates";
import {
  computeSettlement,
  resolveIncomes,
  resolveSettlementShare,
  resolveUserShare,
  type SettlementTx,
} from "@/lib/settlement";

const ME = "user-1";
const PARTNER = "user-2";

function tx(partial: Partial<SettlementTx>): SettlementTx {
  return {
    amount: -100,
    type: "Débito",
    division: "Conjunta 50/50",
    date: "2026-06-10",
    billing_date: null,
    responsible_id: ME,
    ...partial,
  };
}

describe("dates", () => {
  it("parses YYYY-MM-DD as a local date (no UTC shift to the previous day)", () => {
    const d = parseLocalDate("2026-06-01");
    expect(d.getFullYear()).toBe(2026);
    expect(d.getMonth()).toBe(5);
    expect(d.getDate()).toBe(1);
  });

  it("monthKey takes the month straight from the string", () => {
    expect(monthKey("2026-06-01")).toBe("2026-06");
    expect(monthKey("2026-06-01T00:00:00Z")).toBe("2026-06");
  });
});

describe("computeSettlement", () => {
  it("splits a 50/50 expense paid by me: partner owes me half", () => {
    const r = computeSettlement({
      transactions: [tx({ amount: -200 })],
      month: "2026-06",
      userId: ME,
      userShare: 0.5,
    });
    expect(r.totalJoint).toBe(200);
    expect(r.userShouldPay).toBe(100);
    expect(r.userPaid).toBe(200);
    expect(r.diff).toBe(100);
  });

  it("ignores income even when marked as joint", () => {
    const r = computeSettlement({
      transactions: [
        tx({ amount: -100 }),
        tx({ amount: 5000, type: "Entrada", division: "Conjunta 50/50" }),
      ],
      month: "2026-06",
      userId: ME,
      userShare: 0.5,
    });
    expect(r.totalJoint).toBe(100);
  });

  it("ignores individual expenses", () => {
    const r = computeSettlement({
      transactions: [tx({ amount: -100 }), tx({ amount: -999, division: "Individual" })],
      month: "2026-06",
      userId: ME,
      userShare: 0.5,
    });
    expect(r.totalJoint).toBe(100);
  });

  it("counts an expense on the 1st in its own month", () => {
    const r = computeSettlement({
      transactions: [tx({ date: "2026-06-01" }), tx({ date: "2026-05-31" })],
      month: "2026-06",
      userId: ME,
      userShare: 0.5,
    });
    expect(r.totalJoint).toBe(100);
  });

  it("uses the invoice month (billing_date) for credit installments", () => {
    const installments = [0, 1, 2].map((i) =>
      tx({
        type: "Crédito",
        amount: -100,
        date: "2026-06-10",
        billing_date: `2026-0${6 + i}-01`,
      }),
    );
    const r = computeSettlement({
      transactions: installments,
      month: "2026-07",
      userId: ME,
      userShare: 0.5,
    });
    expect(r.totalJoint).toBe(100);
  });

  it("applies the proportional share only to 'Proporcional' expenses", () => {
    const r = computeSettlement({
      transactions: [
        tx({ amount: -100, division: "Proporcional", responsible_id: PARTNER }),
        tx({ amount: -100, division: "Conjunta 50/50", responsible_id: PARTNER }),
      ],
      month: "2026-06",
      userId: ME,
      userShare: 0.7,
    });
    expect(r.userShouldPay).toBeCloseTo(70 + 50);
    expect(r.userPaid).toBe(0);
    expect(r.diff).toBeCloseTo(-120); // I owe my partner
  });
});

describe("resolveIncomes", () => {
  it("reads incomes keyed by profile id, so each partner sees their own", () => {
    const settings = { incomes: { [ME]: 3000, [PARTNER]: 7000 } };
    expect(resolveIncomes(settings, ME, PARTNER)).toEqual({ user: 3000, partner: 7000 });
    expect(resolveIncomes(settings, PARTNER, ME)).toEqual({ user: 7000, partner: 3000 });
  });

  it("falls back to legacy incomeA/incomeB", () => {
    expect(resolveIncomes({ incomeA: 1, incomeB: 2 }, ME, PARTNER)).toEqual({ user: 1, partner: 2 });
  });

  it("handles missing settings", () => {
    expect(resolveIncomes(null, ME, PARTNER)).toEqual({ user: 0, partner: 0 });
  });
});

describe("resolveUserShare", () => {
  it("is proportional to income when the model is proportional", () => {
    expect(resolveUserShare("proportional", { user: 3000, partner: 7000 })).toBeCloseTo(0.3);
  });

  it("is 50% under the fixed model, whatever the incomes", () => {
    expect(resolveUserShare("fixed", { user: 3000, partner: 7000 })).toBe(0.5);
  });

  it("is 50% when no income was informed", () => {
    expect(resolveUserShare("proportional", { user: 0, partner: 0 })).toBe(0.5);
  });
});

describe("resolveSettlementShare", () => {
  it("is unknown until the couple settings are loaded", () => {
    expect(resolveSettlementShare(undefined, ME, PARTNER)).toBeNull();
  });

  it("is 50% while one of the incomes was never informed", () => {
    const settings = { divisionModel: "proportional", incomes: { [ME]: 6000 } };
    expect(resolveSettlementShare(settings, ME, PARTNER)).toBe(0.5);
  });

  it("respects an income informed as zero", () => {
    const settings = { divisionModel: "proportional", incomes: { [ME]: 6000, [PARTNER]: 0 } };
    expect(resolveSettlementShare(settings, ME, PARTNER)).toBe(1);
  });

  it("is proportional when both incomes are known, including the legacy format", () => {
    const incomes = { [ME]: 6000, [PARTNER]: 4000 };
    expect(resolveSettlementShare({ incomes }, ME, PARTNER)).toBeCloseTo(0.6);
    expect(resolveSettlementShare({ incomeA: 6000, incomeB: 4000 }, ME, PARTNER)).toBeCloseTo(0.6);
  });
});
