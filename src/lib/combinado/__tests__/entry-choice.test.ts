import { describe, expect, it } from "vitest";
import { choiceFromRow, choiceToColumns, defaultCouplePart } from "../entry-choice";

describe("defaultCouplePart (R7)", () => {
  it("recorrente ou parcelado: Conta fixa; senão Dia a dia", () => {
    expect(defaultCouplePart({ isRecurring: true, isInstallment: false })).toBe("fixed");
    expect(defaultCouplePart({ isRecurring: false, isInstallment: true })).toBe("fixed");
    expect(defaultCouplePart({ isRecurring: false, isInstallment: false })).toBe("daily");
  });
});

describe("choiceToColumns", () => {
  it("do casal: parte escolhida, sem dono, divisão antiga pela forma do plano", () => {
    expect(choiceToColumns({ scope: "couple", part: "daily" }, "proportional")).toEqual({
      part: "daily",
      owner_id: null,
      division: "Proporcional",
    });
    expect(choiceToColumns({ scope: "couple", part: "fixed" }, "equal")).toEqual({
      part: "fixed",
      owner_id: null,
      division: "Conjunta 50/50",
    });
    expect(choiceToColumns({ scope: "couple", part: "fixed" }, "equal_leftover").division).toBe(
      "Conjunta 50/50",
    );
    // Sem plano: meio a meio, o padrão das telas antigas.
    expect(choiceToColumns({ scope: "couple", part: "fixed" }, null).division).toBe("Conjunta 50/50");
  });

  it("pessoal: dono escolhido, que pode não ser quem pagou (R8, E5)", () => {
    expect(choiceToColumns({ scope: "personal", owner: "b" }, "equal")).toEqual({
      part: "personal",
      owner_id: "b",
      division: "Individual",
    });
  });
});

describe("choiceFromRow", () => {
  it("lê a parte gravada", () => {
    expect(choiceFromRow({ part: "fixed", owner_id: null })).toEqual({ scope: "couple", part: "fixed" });
    expect(choiceFromRow({ part: "personal", owner_id: "b" })).toEqual({
      scope: "personal",
      owner: "b",
    });
  });

  it("sem parte, pessoal sem dono, meta ou neutro: a tela pergunta de novo", () => {
    expect(choiceFromRow({ part: null, owner_id: null })).toBeNull();
    expect(choiceFromRow({ part: "personal", owner_id: null })).toBeNull();
    expect(choiceFromRow({ part: "goal", owner_id: null })).toBeNull();
    expect(choiceFromRow({ part: "neutral", owner_id: null })).toBeNull();
  });
});
