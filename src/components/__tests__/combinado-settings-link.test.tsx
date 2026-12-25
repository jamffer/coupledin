import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { CombinadoSettingsLink } from "@/components/combinado/combinado-settings-link";

const mocks = vi.hoisted(() => ({ enabled: true, plan: null as { model: string } | null }));

vi.mock("@/hooks/use-couple-plan", () => ({
  useCouplePlan: () => ({ plan: mocks.plan }),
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
  });

  it("mostra o combinado ativo", () => {
    mocks.plan = { model: "equal_leftover" };
    render(<CombinadoSettingsLink />);
    expect(screen.getByText("Combinado de agora: Mesma sobra")).toBeInTheDocument();
  });

  it("sem plano, diz que ainda não há combinado", () => {
    render(<CombinadoSettingsLink />);
    expect(screen.getByText("Vocês ainda não montaram o combinado.")).toBeInTheDocument();
  });

  it("leva para /combinado com a chave ligada", () => {
    render(<CombinadoSettingsLink />);
    expect(screen.getByRole("link", { name: /montar ou ajustar o combinado/i })).toHaveAttribute(
      "href",
      "/combinado",
    );
  });

  it("não aparece com a chave desligada", () => {
    mocks.enabled = false;
    const { container } = render(<CombinadoSettingsLink />);
    expect(container).toBeEmptyDOMElement();
  });
});
