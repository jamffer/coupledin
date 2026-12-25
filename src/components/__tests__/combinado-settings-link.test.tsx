import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { CombinadoSettingsLink } from "@/components/combinado/combinado-settings-link";

const mocks = vi.hoisted(() => ({
  enabled: true,
  plan: null as { model: string } | null,
  isLoading: false,
  proposalKind: "none" as string,
}));

vi.mock("@/hooks/use-couple-plan", () => ({
  useCouplePlan: () => ({
    plan: mocks.plan,
    isLoading: mocks.isLoading,
    proposal: { kind: mocks.proposalKind },
  }),
}));

vi.mock("@/lib/features", () => ({
  get COMBINADO_ENABLED() {
    return mocks.enabled;
  },
}));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ to, children, ...rest }: { to: string; children: React.ReactNode }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}));

describe("CombinadoSettingsLink", () => {
  beforeEach(() => {
    mocks.enabled = true;
    mocks.plan = null;
    mocks.isLoading = false;
    mocks.proposalKind = "none";
  });

  it("mostra o combinado ativo e o link para ajustar", () => {
    mocks.plan = { model: "equal_leftover" };
    render(<CombinadoSettingsLink />);
    expect(screen.getByText("Combinado de agora: Mesma sobra")).toBeInTheDocument();
    const link = screen.getByRole("link", { name: "Ajustar o combinado" });
    expect(link).toHaveAttribute("href", "/combinado");
    expect(link).toHaveClass("min-h-11");
  });

  it("sem plano, diz que ainda não há combinado e convida a montar", () => {
    render(<CombinadoSettingsLink />);
    expect(screen.getByText("Vocês ainda não montaram o combinado.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Montar nosso combinado" })).toHaveAttribute(
      "href",
      "/combinado",
    );
  });

  it("carregando: esqueleto, sem dizer que não há combinado (Designer 10)", () => {
    mocks.isLoading = true;
    const { container } = render(<CombinadoSettingsLink />);
    expect(container.querySelector(".animate-pulse")).not.toBeNull();
    expect(screen.queryByText("Vocês ainda não montaram o combinado.")).not.toBeInTheDocument();
  });

  it("com proposta pendente, mostra o selo", () => {
    mocks.plan = { model: "equal" };
    mocks.proposalKind = "needs_answer";
    render(<CombinadoSettingsLink />);
    expect(screen.getByText("Proposta pendente")).toBeInTheDocument();
  });

  it("sem proposta, nada de selo", () => {
    mocks.plan = { model: "equal" };
    render(<CombinadoSettingsLink />);
    expect(screen.queryByText("Proposta pendente")).not.toBeInTheDocument();
  });

  it("não aparece com a chave desligada", () => {
    mocks.enabled = false;
    const { container } = render(<CombinadoSettingsLink />);
    expect(container).toBeEmptyDOMElement();
  });
});
