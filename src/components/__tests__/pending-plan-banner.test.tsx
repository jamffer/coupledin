import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { PendingPlanBanner } from "@/components/combinado/pending-plan-banner";
import { describeProposal, type ProposalRow } from "@/lib/combinado";

const mocks = vi.hoisted(() => ({
  me: "b",
  view: { kind: "none" } as unknown,
  accept: vi.fn(),
  reject: vi.fn(),
  resend: vi.fn(),
}));

vi.mock("@tanstack/react-router", () => ({
  Link: ({ to, children, ...rest }: { to: string; children: React.ReactNode }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock("@/hooks/use-profile", () => ({
  useProfile: () => ({
    profile: { id: mocks.me, display_name: mocks.me === "a" ? "Ana" : "Beto" },
    partnerProfile: { id: mocks.me === "a" ? "b" : "a", display_name: mocks.me === "a" ? "Beto" : "Ana" },
  }),
}));

vi.mock("@/hooks/use-couple-plan", () => ({
  useCouplePlan: () => ({
    proposal: mocks.view,
    creatorId: "a",
    accept: { mutate: mocks.accept, isPending: false },
    reject: { mutate: mocks.reject, isPending: false },
    resend: { mutate: mocks.resend, isPending: false },
  }),
}));

const row = (over: Partial<ProposalRow> = {}): ProposalRow => ({
  id: "p1",
  starts_month: "2027-01-01",
  status: "proposed",
  proposed_by: "a",
  model: "proportional",
  fixed_cents: 300_000,
  daily_cents: 100_000,
  future_cents: 100_000,
  incomes: { a: 600_000, b: 400_000 },
  ...over,
});

function show(plan: ProposalRow | null, me: string) {
  mocks.me = me;
  mocks.view = describeProposal(plan, me, "2027-01");
  return render(<PendingPlanBanner />);
}

describe("PendingPlanBanner", () => {
  beforeEach(() => vi.clearAllMocks());

  it("sem proposta não mostra nada", () => {
    const { container } = show(null, "b");
    expect(container).toBeEmptyDOMElement();
  });

  it("o parceiro vê o novo livre de cada um e pode aceitar ou recusar (R2)", async () => {
    show(row(), "b");
    expect(screen.getByText(/Ana propôs um novo combinado a partir de janeiro de 2027/)).toBeInTheDocument();
    // Proporcional: partes de R$ 5.000 em renda de R$ 10.000; livre 3.000 (Ana) e 2.000 (Beto).
    expect(screen.getByText(/Seu livre: R\$\s?2\.000,00/)).toBeInTheDocument();
    expect(screen.getByText(/Livre de Ana: R\$\s?3\.000,00/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Aceitar" }));
    expect(mocks.accept).toHaveBeenCalledWith("p1");
    await userEvent.click(screen.getByRole("button", { name: "Recusar" }));
    expect(mocks.reject).toHaveBeenCalledWith("p1");
  });

  it("resume a proposta e leva para o combinado (Designer 8)", () => {
    show(row(), "b");
    expect(
      screen.getByText(/Proporcional à renda · Contas fixas R\$\s?3\.000,00 · Dia a dia R\$\s?1\.000,00 · Futuro R\$\s?1\.000,00/),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver no combinado" })).toHaveAttribute("href", "/combinado");
  });

  it("livre negativo na proposta aparece com o sinal −", () => {
    // Meio a meio: cada um paga 4.000; Beto ganha 3.000 e fica com −1.000.
    show(row({ model: "equal", fixed_cents: 600_000, daily_cents: 100_000, future_cents: 100_000, incomes: { a: 600_000, b: 300_000 } }), "b");
    expect(screen.getByText(/Seu livre: −R\$\s?1\.000,00/)).toBeInTheDocument();
  });

  it("quem propôs espera e pode cancelar", async () => {
    show(row(), "a");
    expect(screen.getByText(/Falta Beto aceitar/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Aceitar" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Cancelar proposta" }));
    expect(mocks.reject).toHaveBeenCalledWith("p1");
  });

  it("proposta de mês passado: reenviar para este mês ou dispensar, sem Aceitar", async () => {
    show(row({ starts_month: "2026-11-01" }), "b");
    expect(screen.getByText(/novembro de 2026, que já passou/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Aceitar" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Reenviar para este mês" }));
    expect(mocks.resend).toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Dispensar" }));
    expect(mocks.reject).toHaveBeenCalledWith("p1");
  });

  it("os dois parceiros veem os mesmos valores de livre (R3)", () => {
    const { unmount } = show(row(), "b");
    const forB = [screen.getByText(/Seu livre/).textContent, screen.getByText(/Livre de Ana/).textContent];
    unmount();
    show(row({ proposed_by: "b" }), "a");
    expect(screen.getByText(/Seu livre/).textContent).toMatch(/3\.000,00/);
    expect(screen.getByText(/Livre de Beto/).textContent).toMatch(/2\.000,00/);
    expect(forB[0]).toMatch(/2\.000,00/);
    expect(forB[1]).toMatch(/3\.000,00/);
  });
});
