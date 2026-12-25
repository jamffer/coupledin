import { describe, expect, it } from "vitest";
import {
  describeProposal,
  firstPerson,
  planFromRow,
  resendProposalArgs,
  type ProposalRow,
} from "../proposal";
import { computePlan } from "../plan";

const row = (over: Partial<ProposalRow> = {}): ProposalRow => ({
  id: "p1",
  starts_month: "2027-01-01",
  status: "proposed",
  proposed_by: "a",
  model: "proportional",
  fixed_cents: 100_000,
  daily_cents: 50_000,
  future_cents: 20_000,
  incomes: { a: 300_000, b: 200_000 },
  ...over,
});

describe("describeProposal", () => {
  it("sem proposta: nada a mostrar", () => {
    expect(describeProposal(null, "a", "2027-01")).toEqual({ kind: "none" });
  });

  it("quem propôs espera o parceiro e pode cancelar", () => {
    const view = describeProposal(row(), "a", "2027-01");
    expect(view.kind).toBe("waiting_partner");
    if (view.kind === "none") throw new Error("esperava proposta");
    expect(view.actions).toEqual(["cancel"]);
  });

  it("o parceiro pode aceitar ou recusar uma proposta deste mês ou de um mês futuro", () => {
    for (const month of ["2027-01-01", "2027-03-01"]) {
      const view = describeProposal(row({ starts_month: month }), "b", "2027-01");
      expect(view.kind).toBe("needs_answer");
      if (view.kind === "none") throw new Error("esperava proposta");
      expect(view.actions).toEqual(["accept", "reject"]);
    }
  });

  it("proposta de um mês que já passou: os dois podem reenviar para este mês ou dispensar", () => {
    for (const me of ["a", "b"]) {
      const view = describeProposal(row({ starts_month: "2026-12-01" }), me, "2027-01");
      expect(view.kind).toBe("expired");
      if (view.kind === "none") throw new Error("esperava proposta");
      expect(view.actions).toEqual(["resend", "dismiss"]);
    }
  });

  it("quem propôs saiu da conta (proposed_by nulo): o outro ainda responde", () => {
    const view = describeProposal(row({ proposed_by: null }), "b", "2027-01");
    expect(view.kind).toBe("needs_answer");
  });

  it("ignora linhas que não são proposta pendente", () => {
    expect(describeProposal(row({ status: "active" }), "b", "2027-01")).toEqual({ kind: "none" });
  });

  it("recusa mês inválido", () => {
    expect(() => describeProposal(row(), "a", "2027-13")).toThrow(RangeError);
    expect(() => describeProposal(row({ starts_month: "janeiro" }), "a", "2027-01")).toThrow(
      RangeError,
    );
  });
});

describe("resendProposalArgs", () => {
  it("reenvia os mesmos valores começando no mês atual", () => {
    expect(resendProposalArgs(row({ starts_month: "2026-11-01" }), "2027-01")).toEqual({
      p_starts_month: "2027-01-01",
      p_model: "proportional",
      p_fixed_cents: 100_000,
      p_daily_cents: 50_000,
      p_future_cents: 20_000,
      p_incomes: { a: 300_000, b: 200_000 },
    });
  });

  it("não devolve a mesma referência de rendas", () => {
    const plan = row();
    expect(resendProposalArgs(plan, "2027-01").p_incomes).not.toBe(plan.incomes);
  });
});

describe("planFromRow", () => {
  it("monta o plano em centavos com quem criou o espaço primeiro (R22)", () => {
    expect(planFromRow(row(), "b")).toEqual({
      people: ["b", "a"],
      incomes: { a: 300_000, b: 200_000 },
      fixed: 100_000,
      daily: 50_000,
      future: 20_000,
      model: "proportional",
      activeSince: "2027-01-01",
    });
  });

  it("os dois parceiros recebem o mesmo plano e o mesmo livre", () => {
    const plan = row({ incomes: { a: 100_001, b: 100_000 }, model: "equal" });
    expect(computePlan(planFromRow(plan, "a"))).toEqual(computePlan(planFromRow(plan, "a")));
  });

  it("quem criou não está nas rendas: ordem estável pelo id, igual para os dois", () => {
    expect(planFromRow(row(), null).people).toEqual(["a", "b"]);
    expect(planFromRow(row(), "z").people).toEqual(["a", "b"]);
  });

  it("activeSince é o dia do aceite em Brasília (ressalva 2 do QA, D3)", () => {
    const at = (accepted_at: string) =>
      planFromRow(row({ status: "active", accepted_at }), "a").activeSince;
    expect(at("2026-12-15T15:00:00Z")).toBe("2026-12-15");
    // 15/12 às 22:30 em Brasília já é 16/12 no UTC.
    expect(at("2026-12-16T01:30:00Z")).toBe("2026-12-15");
  });

  it("sem aceite registrado: o dia 1 do mês de início", () => {
    expect(planFromRow(row({ accepted_at: null }), "a").activeSince).toBe("2027-01-01");
  });

  it("activeSince explícito ainda vence", () => {
    const plan = row({ accepted_at: "2026-12-15T15:00:00Z" });
    expect(planFromRow(plan, "a", "2026-12-01").activeSince).toBe("2026-12-01");
  });

  it("quem vem primeiro: o criador; senão o perfil mais antigo, depois o id, como no banco (R4)", () => {
    const members = [
      { id: "a", created_at: "2026-05-02T10:00:00Z" },
      { id: "b", created_at: "2026-05-01T10:00:00Z" },
    ];
    expect(firstPerson("a", members)).toBe("a");
    // Sem criador ou criador que saiu do casal: o perfil mais antigo (b), não o menor id (a).
    expect(firstPerson(null, members)).toBe("b");
    expect(firstPerson("ex", members)).toBe("b");
    // Mesmo instante: o menor id.
    const tie = members.map((m) => ({ ...m, created_at: "2026-05-01T10:00:00Z" }));
    expect(firstPerson(null, tie)).toBe("a");
    expect(firstPerson(null, [])).toBeNull();
  });

  it("recusa rendas que não são de exatamente duas pessoas", () => {
    expect(() => planFromRow(row({ incomes: { a: 1 } }), "a")).toThrow(RangeError);
    expect(() => planFromRow(row({ incomes: { a: 1, b: 2, c: 3 } }), "a")).toThrow(RangeError);
  });
});