import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { FitNumber } from "@/components/ui/fit-number";
import { StatTile } from "@/components/ui/stat-tile";
import { ArrowUpRight } from "lucide-react";

describe("FitNumber", () => {
  it("mostra o valor inteiro, sem cortar, e encolhe a fonte pela largura disponível", () => {
    render(<FitNumber value="R$ 1.234.567,89" maxRem={2.75} />);
    const n = screen.getByText("R$ 1.234.567,89");
    expect(n.className).not.toMatch(/truncate/);
    expect(n.className).toMatch(/whitespace-nowrap/);
    // Tamanho = o menor entre o máximo e (largura do contêiner / nº de caracteres).
    expect(n.style.getPropertyValue("--fit-size")).toContain("min(2.75rem");
    expect(n.style.getPropertyValue("--fit-size")).toContain("cqi");
    expect(n.style.getPropertyValue("--fit-size")).toContain("15");
    expect(n.parentElement?.className).toMatch(/@container/);
  });
});

describe("StatTile", () => {
  it("não corta valores grandes e cabe na coluna (min-w-0)", () => {
    render(<StatTile icon={ArrowUpRight} label="Entradas do mês" value="R$ 1.234.567,89" />);
    const v = screen.getByText("R$ 1.234.567,89");
    expect(v.className).not.toMatch(/truncate/);
    expect(v.closest(".surface-card")?.className).toMatch(/min-w-0/);
  });
});
