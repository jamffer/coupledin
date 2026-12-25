import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { UnclassifiedList } from "@/components/combinado/unclassified-list";

// Revisão do QA no PR #10, ressalva 3: "itens para revisar" levava a um /revisar vazio.
const mocks = vi.hoisted(() => ({
  rows: [] as unknown[],
  error: null as { message: string } | null,
  filters: [] as string[],
}));

vi.mock("@/hooks/use-profile", () => ({
  useProfile: () => ({
    profile: { id: "a", display_name: "Ana", couple_id: "c1" },
    partnerProfile: { id: "b", display_name: "Beto" },
  }),
}));
vi.mock("@/integrations/supabase/client", () => {
  const chain = {
    select: () => chain,
    eq: (col: string, v: string) => (mocks.filters.push(`${col}=${v}`), chain),
    is: (col: string, v: null) => (mocks.filters.push(`${col} is ${v}`), chain),
    order: () => chain,
    limit: () => Promise.resolve({ data: mocks.error ? null : mocks.rows, error: mocks.error }),
  };
  return { supabase: { from: () => chain } };
});
vi.mock("@/components/transaction-modal", () => ({
  TransactionModal: ({ isOpen, editingTx }: { isOpen: boolean; editingTx: { description: string } | null }) =>
    isOpen ? <div role="dialog">Editando {editingTx?.description}</div> : null,
}));

const tx = (over: Record<string, unknown>) => ({
  id: "t1",
  date: "2026-12-10",
  description: "Mercado",
  amount: -120,
  type: "Débito",
  user_id: "a",
  couple_id: "c1",
  part: null,
  ...over,
});

function renderList() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <UnclassifiedList />
    </QueryClientProvider>,
  );
}

describe("UnclassifiedList", () => {
  beforeEach(() => {
    mocks.rows = [];
    mocks.filters = [];
    mocks.error = null;
  });

  it("lista os lançamentos do casal sem classificação e abre a edição", async () => {
    mocks.rows = [tx({})];
    renderList();

    expect(await screen.findByText("Mercado")).toBeInTheDocument();
    expect(mocks.filters).toEqual(expect.arrayContaining(["couple_id=c1", "part is null"]));
    await userEvent.click(screen.getByRole("button", { name: /classificar mercado/i }));
    expect(screen.getByRole("dialog")).toHaveTextContent("Editando Mercado");
  });

  it("lançamento do par: avisa que só quem lançou classifica, sem botão que falharia (D7)", async () => {
    mocks.rows = [tx({ id: "t2", description: "Farmácia", user_id: "b" })];
    renderList();

    expect(await screen.findByText("Farmácia")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /classificar farmácia/i })).not.toBeInTheDocument();
    expect(screen.getByText(/beto lançou/i)).toBeInTheDocument();
  });

  it("sem itens: não mostra nada", async () => {
    renderList();
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByText(/sem classifica/i)).not.toBeInTheDocument();
  });
  it("erro ao carregar: avisa em português em vez de sumir (ressalva 2 do QA)", async () => {
    mocks.error = { message: "JWT expired" };
    renderList();

    expect(await screen.findByRole("alert")).toHaveTextContent(/não deu para carregar/i);
    expect(screen.queryByText(/jwt/i)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /tentar de novo/i })).toBeInTheDocument();
  });
});
