import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { TransactionModal } from "@/components/transaction-modal";

const mocks = vi.hoisted(() => ({
  enabled: true,
  inserted: [] as unknown[],
  planModel: "proportional" as string | null,
}));

vi.mock("@/lib/features", () => ({
  get COMBINADO_ENABLED() {
    return mocks.enabled;
  },
}));
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ user: { id: "b" } }) }));
vi.mock("@/hooks/use-profile", () => ({
  useProfile: () => ({
    profile: { id: "b", display_name: "Beto", couple_id: "c1" },
    partnerProfile: { id: "a", display_name: "Ana" },
  }),
}));
vi.mock("@/hooks/use-couple-plan", () => ({
  useCouplePlan: () => ({ plan: mocks.planModel ? { model: mocks.planModel } : null }),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (table: string) => ({
      select: async () => ({ data: [], error: null }),
      insert: async (row: unknown) => {
        if (table === "transactions") mocks.inserted.push(row);
        return { error: null };
      },
    }),
  },
}));

// O Radix (Select, Switch) mede elementos; o jsdom não tem ResizeObserver.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

function renderModal() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <TransactionModal isOpen onClose={() => {}} editingTx={null} />
    </QueryClientProvider>,
  );
}

async function fillBasics() {
  await userEvent.type(screen.getByPlaceholderText("Ex: Aluguel, Supermercado..."), "Mercado");
  const amount = screen.getByPlaceholderText("0,00");
  await userEvent.clear(amount);
  await userEvent.type(amount, "100");
}

describe("TransactionModal: Do casal ou seu?", () => {
  beforeEach(() => {
    mocks.enabled = true;
    mocks.inserted = [];
    mocks.planModel = "proportional";
  });

  it("gasto do casal grava part e a divisão que corresponde ao plano", async () => {
    renderModal();
    expect(screen.getByText("Do casal ou seu?")).toBeInTheDocument();
    expect(screen.queryByText("Divisão")).not.toBeInTheDocument();
    await fillBasics();
    // padrão: do casal, Dia a dia (não é recorrente nem parcelado)
    expect(screen.getByLabelText("Dia a dia")).toBeChecked();
    await userEvent.click(screen.getByRole("button", { name: /adicionar lançamento/i }));
    expect(mocks.inserted).toHaveLength(1);
    expect(mocks.inserted[0]).toMatchObject({ part: "daily", owner_id: null, division: "Proporcional" });
  });

  it("R7: gasto recorrente vem marcado como Conta fixa", async () => {
    renderModal();
    await fillBasics();
    expect(screen.getByLabelText("Dia a dia")).toBeChecked();
    await userEvent.click(screen.getByRole("switch"));
    expect(screen.getByLabelText("Conta fixa")).toBeChecked();
    await userEvent.click(screen.getByRole("button", { name: /adicionar lançamento/i }));
    expect(mocks.inserted[0]).toMatchObject({ part: "fixed", is_recurring: true });
  });

  it("gasto pessoal grava o dono e a divisão Individual", async () => {
    renderModal();
    await fillBasics();
    await userEvent.click(screen.getByLabelText("Pessoal (sai do livre)"));
    await userEvent.click(screen.getByLabelText("Ana"));
    await userEvent.click(screen.getByRole("button", { name: /adicionar lançamento/i }));
    expect(mocks.inserted[0]).toMatchObject({ part: "personal", owner_id: "a", division: "Individual" });
  });

  it("sem plano, gasto do casal fica meio a meio", async () => {
    mocks.planModel = null;
    renderModal();
    await fillBasics();
    await userEvent.click(screen.getByLabelText("Conta fixa"));
    await userEvent.click(screen.getByRole("button", { name: /adicionar lançamento/i }));
    expect(mocks.inserted[0]).toMatchObject({ part: "fixed", owner_id: null, division: "Conjunta 50/50" });
  });

  it("Designer 5: rola no celular, pergunta logo depois do valor e observações no fim", () => {
    renderModal();
    expect(screen.getByRole("dialog")).toHaveClass("max-h-[90dvh]", "overflow-y-auto");
    const scope = screen.getByText("Do casal ou seu?");
    const date = screen.getByText("Data");
    const notes = screen.getByText("Observações");
    // DOCUMENT_POSITION_FOLLOWING = 4: o segundo vem depois do primeiro.
    expect(scope.compareDocumentPosition(date) & 4).toBeTruthy();
    expect(scope.compareDocumentPosition(notes) & 4).toBeTruthy();
    expect(screen.getByText("Repetir todo mês").compareDocumentPosition(notes) & 4).toBeTruthy();
  });

  it("Designer 5: opções grandes, textos claros e Quem pagou separado do livre (R8)", async () => {
    renderModal();
    expect(screen.queryByText("Seu ou do par")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Pessoal (sai do livre)").closest("label")).toHaveClass("min-h-11");
    expect(screen.getByLabelText("Dia a dia").closest("label")).toHaveClass("min-h-11");
    expect(screen.getByText("Aluguel, luz, parcelas")).toBeInTheDocument();
    expect(screen.getByText("Mercado, farmácia, saídas")).toBeInTheDocument();
    expect(screen.getByText("Quem pagou")).toBeInTheDocument();
    expect(screen.queryByText("Responsável")).not.toBeInTheDocument();
    expect(screen.getByText("Só entra no acerto. Não muda o livre.")).toBeInTheDocument();
    expect(screen.getByText("Do casal ou seu?")).not.toHaveClass("opacity-60");
  });

  it("com a chave desligada, mantém o campo Divisão e não envia part", async () => {
    mocks.enabled = false;
    renderModal();
    expect(screen.queryByText("Do casal ou seu?")).not.toBeInTheDocument();
    expect(screen.getByText("Divisão")).toBeInTheDocument();
    // Layout antigo intacto (Designer 5 só com a chave ligada).
    expect(screen.getByText("Responsável")).toHaveClass("opacity-60");
    expect(screen.queryByText("Quem pagou")).not.toBeInTheDocument();
    // 1ª entrega mobile: a rolagem interna agora vale também com a chave desligada.
    expect(screen.getByRole("dialog")).toHaveClass("max-h-[90dvh]", "overflow-y-auto");
    expect(screen.getByText("Observações").compareDocumentPosition(screen.getByText("Data")) & 4).toBeTruthy();
    await fillBasics();
    await userEvent.click(screen.getByRole("button", { name: /adicionar lançamento/i }));
    expect(mocks.inserted[0]).not.toHaveProperty("part");
    expect(mocks.inserted[0]).toMatchObject({ division: "Conjunta 50/50" });
  });
});
