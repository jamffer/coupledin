import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { PeriodPills } from "@/components/ui/period-pills";
import { SmoothLineChart } from "@/components/ui/smooth-line-chart";
import { DonutChart } from "@/components/ui/donut-chart";

describe("PeriodPills", () => {
  const options = [
    { value: "3", label: "3M" },
    { value: "6", label: "6M" },
    { value: "12", label: "1A" },
  ];

  it("é um grupo de opções com alvo de 44px e a atual marcada", () => {
    render(<PeriodPills label="Período do gráfico" options={options} value="6" onChange={() => {}} />);
    const group = screen.getByRole("radiogroup", { name: "Período do gráfico" });
    expect(group).toBeInTheDocument();
    for (const o of screen.getAllByRole("radio")) expect(o).toHaveClass("min-h-11", "min-w-11");
    expect(screen.getByRole("radio", { name: "6M" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("radio", { name: "3M" })).toHaveAttribute("aria-checked", "false");
  });

  it("avisa a escolha", async () => {
    const onChange = vi.fn();
    render(<PeriodPills label="Período" options={options} value="6" onChange={onChange} />);
    await userEvent.click(screen.getByRole("radio", { name: "1A" }));
    expect(onChange).toHaveBeenCalledWith("12");
  });
});

describe("SmoothLineChart", () => {
  it("desenha a linha e descreve os dados para leitor de tela", () => {
    render(
      <SmoothLineChart
        label="Saldo no fim de cada mês"
        points={[
          { key: "a", label: "nov", value: 100 },
          { key: "b", label: "dez", value: 250 },
        ]}
        formatValue={(v) => `R$ ${v}`}
      />,
    );
    const chart = screen.getByRole("img", { name: /Saldo no fim de cada mês/ });
    expect(chart.getAttribute("aria-label")).toContain("nov: R$ 100");
    expect(chart.getAttribute("aria-label")).toContain("dez: R$ 250");
    expect(chart.querySelector("path[data-line]")).not.toBeNull();
  });

  it("não inventa linha com menos de dois pontos", () => {
    const { container } = render(
      <SmoothLineChart label="Saldo" points={[{ key: "a", label: "dez", value: 5 }]} formatValue={String} />,
    );
    expect(container.querySelector("path[data-line]")).toBeNull();
  });
});

describe("DonutChart", () => {
  it("mostra cada fatia com a porcentagem na legenda", () => {
    render(
      <DonutChart
        label="Gastos por categoria"
        slices={[
          { label: "Moradia", value: 300 },
          { label: "Alimentação", value: 100 },
        ]}
        formatValue={(v) => `R$ ${v}`}
      />,
    );
    expect(screen.getByRole("img", { name: /Gastos por categoria/ })).toBeInTheDocument();
    const legend = screen.getByRole("list", { name: "Legenda" });
    expect(legend).toHaveTextContent("Moradia");
    expect(legend).toHaveTextContent("75%");
    expect(legend).toHaveTextContent("25%");
  });

  it("estado vazio sem fatias", () => {
    render(<DonutChart label="Gastos" slices={[]} formatValue={String} emptyText="Nenhum gasto neste período" />);
    expect(screen.getByText("Nenhum gasto neste período")).toBeInTheDocument();
    expect(screen.queryByRole("img")).toBeNull();
  });
});

describe("DonutChart (legenda dentro do cartão)", () => {
  it("empilha rosca e legenda e só põe lado a lado quando o cartão tem largura", () => {
    const { container } = render(
      <DonutChart label="Gastos" slices={[{ label: "Moradia", value: 3500 }, { label: "Lazer", value: 480 }]} formatValue={(v) => `R$ ${v}`} />,
    );
    const root = container.firstElementChild as HTMLElement;
    expect(root.className).toMatch(/@container/);
    const row = root.firstElementChild as HTMLElement;
    expect(row.className).toMatch(/flex-col/);
    expect(row.className).toMatch(/@md:flex-row/);
    expect(row.className).not.toMatch(/(^|\s)sm:flex-row/);
    expect(screen.getByRole("list", { name: "Legenda" }).className).toMatch(/min-w-0/);
  });
});
