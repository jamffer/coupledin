import { describe, expect, it } from "vitest";
import { monthInSaoPaulo } from "../clock";

describe("monthInSaoPaulo (revisão do QA, item 3)", () => {
  it("usa o mês de Brasília, não o do UTC nem o do navegador", () => {
    // 31/12 às 22:00 em Brasília já é 01/01 no UTC.
    expect(monthInSaoPaulo(new Date("2027-01-01T01:00:00Z"))).toBe("2026-12");
    // 01/01 00:30 em Brasília.
    expect(monthInSaoPaulo(new Date("2027-01-01T03:30:00Z"))).toBe("2027-01");
    // Acre (UTC-5) às 23:30 de 30/11 já é dezembro em Brasília.
    expect(monthInSaoPaulo(new Date("2026-12-01T04:30:00Z"))).toBe("2026-12");
  });

  it("recusa data inválida", () => {
    expect(() => monthInSaoPaulo(new Date("x"))).toThrow(RangeError);
  });
});
