import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { FlowBarsChart } from "@/components/ui/flow-bars-chart";

const brl = (v: number) => `R$ ${v.toFixed(2)}`;
const data = [
  { key: "2026-11", label: "nov", income: 10000, expense: 6000 },
  { key: "2026-12", label: "dez", income: 9000, expense: 7500 },
];

describe("FlowBarsChart (Entradas x Débitos)", () => {
  it("mostra os valores do mês atual e troca ao tocar em outro mês", async () => {
    render(<FlowBarsChart label="Entradas e débitos" data={data} formatValue={brl} />);
    const detail = screen.getByTestId("flow-detail");
    expect(detail).toHaveTextContent("dez");
    expect(detail).toHaveTextContent("R$ 9000.00");
    expect(detail).toHaveTextContent("R$ 7500.00");

    const nov = screen.getByRole("button", { name: /nov: entradas R\$ 10000\.00, débitos R\$ 6000\.00/i });
    expect(nov).toHaveAttribute("aria-pressed", "false");
    expect(nov.className).toMatch(/min-h-11/);
    await userEvent.click(nov);
    expect(nov).toHaveAttribute("aria-pressed", "true");
    expect(detail).toHaveTextContent("R$ 10000.00");
    expect(detail).toHaveTextContent("R$ 6000.00");
  });

  it("barras proporcionais ao maior valor", () => {
    render(<FlowBarsChart label="x" data={data} formatValue={brl} />);
    const bars = document.querySelectorAll<HTMLElement>("[data-bar]");
    expect(bars).toHaveLength(4);
    expect(bars[0].style.height).toBe("100%");
    expect(bars[1].style.height).toBe("60%");
  });

  it("sem movimento mostra aviso e nenhuma barra", () => {
    render(<FlowBarsChart label="x" data={[{ key: "a", label: "dez", income: 0, expense: 0 }]} formatValue={brl} emptyText="Sem movimento" />);
    expect(screen.getByText("Sem movimento")).toBeInTheDocument();
    expect(document.querySelectorAll("[data-bar]")).toHaveLength(0);
  });
});
