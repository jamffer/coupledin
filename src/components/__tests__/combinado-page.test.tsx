import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { CombinadoPage } from "@/components/combinado/combinado-page";

const mocks = vi.hoisted(() => ({
  enabled: true,
  partner: { id: "a", display_name: "Ana" } as { id: string; display_name: string } | null,
  creatorId: "a" as string | null,
  propose: vi.fn(),
  plan: null as unknown,
}));

vi.mock("@/lib/features", () => ({
  get COMBINADO_ENABLED() {
    return mocks.enabled;
  },
}));
vi.mock("@/hooks/use-profile", () => ({
  useProfile: () => ({
    profile: { id: "b", display_name: "Beto", couple_id: "c1" },
    partnerProfile: mocks.partner,
    isLoading: false,
  }),
}));
vi.mock("@/hooks/use-couple-plan", () => ({
  useCouplePlan: () => ({
    currentMonth: "2026-12",
    plan: mocks.plan,
    upcoming: null,
    creatorId: mocks.creatorId,
    proposal: { kind: "none" },
    isLoading: false,
    propose: { mutate: mocks.propose, isPending: false },
    accept: { mutate: vi.fn(), isPending: false },
    reject: { mutate: vi.fn(), isPending: false },
    resend: { mutate: vi.fn(), isPending: false },
  }),
}));

describe("CombinadoPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.enabled = true;
    mocks.partner = { id: "a", display_name: "Ana" };
    mocks.creatorId = "a";
    mocks.plan = null;
  });

  it("chave desligada: não mostra o formulário", () => {
    mocks.enabled = false;
    render(<CombinadoPage />);
    expect(screen.getByText(/ainda não está disponível/)).toBeInTheDocument();
    expect(screen.queryByLabelText(/Renda de/)).not.toBeInTheDocument();
  });

  it("parceiro ainda não entrou: explica e não deixa propor", () => {
    mocks.partner = null;
    render(<CombinadoPage />);
    expect(screen.getByText(/Seu par ainda não entrou/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Propor ao parceiro" })).not.toBeInTheDocument();
  });

  it("quem criou o espaço vem primeiro e a proposta vai para o banco", async () => {
    render(<CombinadoPage />);
    expect(screen.getAllByText(/^Renda de/).map((label) => label.textContent)).toEqual([
      "Renda de Ana",
      "Renda de Beto",
    ]);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Renda de Ana"), "6000");
    await user.type(screen.getByLabelText("Renda de Beto"), "4000");
    await user.type(screen.getByLabelText("Contas fixas"), "3000");
    await user.type(screen.getByLabelText("Dia a dia"), "2000");
    await user.type(screen.getByLabelText("Futuro"), "1000");
    await user.click(screen.getByRole("button", { name: "Propor ao parceiro" }));
    expect(mocks.propose).toHaveBeenCalledWith(
      expect.objectContaining({ incomes: { a: 600_000, b: 400_000 }, startsMonth: "2027-01" }),
    );
  });

  it("mostra o plano que vale neste mês", () => {
    mocks.plan = {
      id: "p1",
      starts_month: "2026-11-01",
      status: "active",
      proposed_by: "a",
      model: "equal",
      fixed_cents: 300_000,
      daily_cents: 200_000,
      future_cents: 100_000,
      incomes: { a: 600_000, b: 400_000 },
    };
    render(<CombinadoPage />);
    expect(screen.getByText(/Combinado de agora: Meio a meio/)).toBeInTheDocument();
    // Começa preenchido com os valores do plano atual.
    expect(screen.getByLabelText("Renda de Ana")).toHaveValue("6.000,00");
  });
});
