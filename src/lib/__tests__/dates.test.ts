import { describe, expect, it } from "vitest";
import { addDaysISO, formatDateBR, parseLocalDate, toISODate, todayISO } from "../dates";

describe("todayISO", () => {
  it("às 21h30 do dia 31 em Brasília ainda é dia 31 (o UTC já virou o mês)", () => {
    // 2026-12-31 21:30 em Brasília = 2027-01-01 00:30 UTC
    const instant = new Date(Date.UTC(2027, 0, 1, 0, 30));
    expect(instant.toISOString().slice(0, 10)).toBe("2027-01-01");
    expect(todayISO(instant)).toBe("2026-12-31");
  });

  it("de manhã devolve o mesmo dia", () => {
    expect(todayISO(new Date(Date.UTC(2026, 11, 25, 12, 0)))).toBe("2026-12-25");
  });
});

describe("addDaysISO", () => {
  it("volta um dia atravessando mês e ano", () => {
    expect(addDaysISO("2027-01-01", -1)).toBe("2026-12-31");
    expect(addDaysISO("2028-02-28", 1)).toBe("2028-02-29");
  });
});

describe("toISODate", () => {
  it("usa o dia do calendário local, não o UTC", () => {
    expect(toISODate(new Date(2026, 11, 10, 23, 59))).toBe("2026-12-10");
    expect(toISODate(new Date(2026, 11, 10, 0, 0))).toBe("2026-12-10");
  });
});

describe("formatDateBR", () => {
  it("mostra data do banco em dd/MM/aaaa sem recuar um dia", () => {
    expect(formatDateBR("2026-12-10")).toBe("10/12/2026");
  });

  it("aceita timestamp e valor vazio ou inválido", () => {
    expect(formatDateBR(new Date(2026, 0, 5, 15).toISOString())).toBe("05/01/2026");
    expect(formatDateBR(null)).toBe("");
    expect(formatDateBR("lixo")).toBe("");
  });
});

describe("parseLocalDate", () => {
  it("lê YYYY-MM-DD como meia-noite local", () => {
    const d = parseLocalDate("2026-12-10");
    expect([d.getFullYear(), d.getMonth(), d.getDate()]).toEqual([2026, 11, 10]);
  });
});
