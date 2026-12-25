import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { OpenFinanceInvestments } from "@/components/investments/open-finance-investments";

const mocks = vi.hoisted(() => ({
  data: [] as Array<Record<string, any>> | undefined,
  isError: false,
}));

vi.mock("@/hooks/use-pluggy-data", () => ({
  usePluggyInvestments: () => ({ data: mocks.data, isLoading: false, isError: mocks.isError }),
}));

describe("OpenFinanceInvestments", () => {
  beforeEach(() => {
    mocks.data = [];
    mocks.isError = false;
  });
  afterEach(() => vi.unstubAllEnvs());

  it("não aparece com a chave desligada", () => {
    vi.stubEnv("VITE_ENABLE_OPEN_FINANCE", "false");
    mocks.data = [{ id: "i1", name: "CDB", balance: 10 }];
    const { container } = render(<OpenFinanceInvestments />);
    expect(container).toBeEmptyDOMElement();
  });

  it("não aparece sem investimentos lidos do banco", () => {
    vi.stubEnv("VITE_ENABLE_OPEN_FINANCE", "true");
    const { container } = render(<OpenFinanceInvestments />);
    expect(container).toBeEmptyDOMElement();
  });

  it("lista os investimentos do banco com saldo e total", () => {
    vi.stubEnv("VITE_ENABLE_OPEN_FINANCE", "true");
    mocks.data = [
      {
        id: "i1",
        name: "CDB Banco X",
        type: "FIXED_INCOME",
        balance: 2000,
        amount_profit: 120.4,
        institution: "Banco X",
        due_date: "2028-03-01",
      },
      { id: "i2", name: "Fundo Y", type: "MUTUAL_FUND", balance: 500.5, amount_profit: null },
    ];

    render(<OpenFinanceInvestments />);

    expect(screen.getByText("CDB Banco X")).toBeInTheDocument();
    expect(screen.getByText("Fundo Y")).toBeInTheDocument();
    expect(screen.getByText(/2\.500,50/)).toBeInTheDocument();
    expect(screen.getByText(/Renda fixa/)).toBeInTheDocument();
    expect(screen.getByText(/01\/03\/2028/)).toBeInTheDocument();
  });

  it("avisa quando não consegue carregar", () => {
    vi.stubEnv("VITE_ENABLE_OPEN_FINANCE", "true");
    mocks.data = undefined;
    mocks.isError = true;
    render(<OpenFinanceInvestments />);
    expect(screen.getByText(/não foi possível carregar os investimentos do banco/i)).toBeInTheDocument();
  });
});
