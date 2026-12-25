import { describe, expect, it } from "vitest";
import { calculateBillingMonth } from "../billing-engine";

describe("calculateBillingMonth", () => {
  it("compra antes do fechamento fica no mês; no dia do fechamento ou depois vai para o seguinte", () => {
    expect(calculateBillingMonth("2026-01-09", 10)).toBe("2026-01-01");
    expect(calculateBillingMonth("2026-01-10", 10)).toBe("2026-02-01");
    expect(calculateBillingMonth("2026-12-15", 10)).toBe("2027-01-01");
  });

  it("fechamento no dia 30 vale como 28/02 em fevereiro", () => {
    expect(calculateBillingMonth("2026-02-27", 30)).toBe("2026-02-01");
    expect(calculateBillingMonth("2026-02-28", 30)).toBe("2026-03-01");
  });

  it("fechamento no dia 31 vale como dia 30 em meses de 30 dias, e 29/02 em ano bissexto", () => {
    expect(calculateBillingMonth("2026-04-30", 31)).toBe("2026-05-01");
    expect(calculateBillingMonth("2026-05-30", 31)).toBe("2026-05-01");
    expect(calculateBillingMonth("2028-02-29", 31)).toBe("2028-03-01");
    expect(calculateBillingMonth("2028-02-28", 31)).toBe("2028-02-01");
  });

  it("compra em 31/01 com fechamento 31 vai para fevereiro, sem pular março", () => {
    expect(calculateBillingMonth("2026-01-31", 31)).toBe("2026-02-01");
    expect(calculateBillingMonth("2026-01-31", 5)).toBe("2026-02-01");
  });
});
