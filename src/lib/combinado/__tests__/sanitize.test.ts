import { describe, expect, it } from "vitest";
import { computeFreeNow } from "../month";
import { sanitizeEntries } from "../sanitize";
import type { Entry, Plan } from "../types";

const people: [string, string] = ["ana", "beto"];
const base = { month: "2026-12", purchaseDate: "2026-12-05" };

describe("sanitizeEntries (revisão do QA, item 1)", () => {
  it("manda pessoal sem dono ou com ex-membro para revisar", () => {
    const entries: Entry[] = [
      { ...base, id: "ok", amount: 100, part: "personal", owner: "ana", payer: "ana" },
      { ...base, id: "sem_dono", amount: 100, part: "personal" },
      { ...base, id: "ex", amount: 100, part: "personal", owner: "carla" },
    ];
    const { entries: kept, review } = sanitizeEntries(entries, people);
    expect(kept.map((e) => e.id)).toEqual(["ok"]);
    expect(review).toEqual(["sem_dono", "ex"]);
  });

  it("pagador de fora do casal vira desconhecido, sem perder o gasto", () => {
    const entries: Entry[] = [
      { ...base, id: "d", amount: 100, part: "daily", payer: "carla" },
      { ...base, id: "p", amount: 50, part: "personal", owner: "beto", payer: "carla" },
    ];
    const { entries: kept, review } = sanitizeEntries(entries, people);
    expect(review).toEqual([]);
    expect(kept.map((e) => e.payer)).toEqual([undefined, undefined]);
  });

  it("não muda o que já está certo e não altera a lista original", () => {
    const entries: Entry[] = [{ ...base, id: "a", amount: 1, part: "fixed", payer: "beto" }];
    const { entries: kept } = sanitizeEntries(entries, people);
    expect(kept).toEqual(entries);
    expect(kept[0]).not.toBe(entries[0]);
  });

  it("com a limpeza, computeFreeNow não derruba a tela", () => {
    const plan: Plan = {
      people,
      incomes: { ana: 600000, beto: 400000 },
      fixed: 300000,
      daily: 200000,
      future: 100000,
      model: "proportional",
      activeSince: "2026-12-01",
    };
    const entries: Entry[] = [
      { ...base, id: "ex", amount: 100, part: "personal", owner: "carla", payer: "carla" },
      { ...base, id: "d", amount: 100, part: "daily", payer: "carla" },
    ];
    expect(() => computeFreeNow({ plan, entries, month: "2026-12" })).toThrow(RangeError);
    const { entries: kept } = sanitizeEntries(entries, people);
    expect(() => computeFreeNow({ plan, entries: kept, month: "2026-12" })).not.toThrow();
  });
});
