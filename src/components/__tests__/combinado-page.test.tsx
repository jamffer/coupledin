import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { CombinadoPage } from "@/components/combinado/combinado-page";

const mocks = vi.hoisted(() => ({
  enabled: true,
  partner: { id: "a", display_name: "Ana" } as { id: string; display_name: string } | null,
  creatorId: "a" as string | null,
  propose: vi.fn(),
  refetch: vi.fn(),
  plan: null as unknown,
  upcoming: null as unknown,
  isLoading: false,
  error: null as unknown,
}));

vi.mock("@tanstack/react-router", () => ({
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  Link: ({ to, children, search, ...rest }: { to: string; search?: unknown; children: React.ReactNode }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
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
    upcoming: mocks.upcoming,
    creatorId: mocks.creatorId,
    proposal: { kind: "none" },
    isLoading: mocks.isLoading,
    error: mocks.error,
    refetch: mocks.refetch,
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
    mocks.upcoming = null;
    mocks.isLoading = false;
    mocks.error = null;
  });

  it("carregando: esqueleto com aria-busy, sem dizer que não há combinado", () => {
    mocks.isLoading = true;
    const { container } = render(<CombinadoPage />);
    expect(container.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(screen.queryByText(/ainda não têm um combinado/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Renda de/)).not.toBeInTheDocument();
  });

  it("erro ao carregar: alerta com Tentar de novo", async () => {
    mocks.error = new Error("falhou");
    render(<CombinadoPage />);
    expect(screen.getByRole("alert")).toHaveTextContent("Não conseguimos carregar o combinado");
    expect(screen.queryByText(/ainda não têm um combinado/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(mocks.refetch).toHaveBeenCalled();
  });

  it("parceiro ainda não entrou: cartão com o convite", () => {
    mocks.partner = null;
    render(<CombinadoPage />);
    expect(screen.getByText("Falta seu par entrar no espaço")).toBeInTheDocument();
    expect(screen.getByText("Quando o convite for aceito, vocês montam o combinado juntos.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Compartilhar convite" })).toHaveAttribute("href", "/invite");
  });

  it("combinado de agora mostra o livre de cada um e o agendado numa faixa", () => {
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
    mocks.upcoming = { ...(mocks.plan as object), id: "p2", starts_month: "2027-01-01", model: "proportional" };
    render(<CombinadoPage />);
    const now = screen.getByRole("region", { name: "Combinado de agora" });
    expect(now).toHaveTextContent(/Livre: Ana R\$\s?3\.000,00 · Beto R\$\s?1\.000,00/);
    expect(screen.getByText(/Já aceito para janeiro de 2027/)).toHaveClass("bg-muted/50");
  });

  it("chave desligada: não mostra o formulário", () => {
    mocks.enabled = false;
    render(<CombinadoPage />);
    expect(screen.getByText(/ainda não está disponível/)).toBeInTheDocument();
    expect(screen.queryByLabelText(/Renda de/)).not.toBeInTheDocument();
  });

  it("parceiro ainda não entrou: não deixa propor", () => {
    mocks.partner = null;
    render(<CombinadoPage />);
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
