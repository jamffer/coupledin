import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { TransactionModal } from "@/components/transaction-modal";
import type { Transaction } from "@/hooks/use-finance-store";

// D1 e D6 da auditoria do Financeiro: "não é gasto" e edição que não troca a parte gravada.
const mocks = vi.hoisted(() => ({
  update: vi.fn(),
  insert: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("@/lib/features", () => ({ COMBINADO_ENABLED: true, AI_ENABLED: false }));
vi.mock("@/hooks/use-couple-plan", () => ({ useCouplePlan: () => ({ plan: null }) }));
vi.mock("sonner", () => ({ toast: { success: mocks.toastSuccess, error: mocks.toastError } }));
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ user: { id: "user-ana" } }) }));
vi.mock("@/hooks/use-profile", () => ({
  useProfile: () => ({
    profile: { id: "user-ana", couple_id: "couple-1", display_name: "Ana" },
    partnerProfile: { id: "user-beto", display_name: "Beto" },
  }),
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => ({
      select: () => Promise.resolve({ data: [], error: null }),
      update: (changes: unknown) => {
        mocks.update(changes);
        return { eq: () => ({ select: () => Promise.resolve({ data: [{ id: "tx" }], error: null }) }) };
      },
      insert: (rows: unknown) => {
        mocks.insert(rows);
        return Promise.resolve({ error: null });
      },
    }),
  },
}));

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

const base: Transaction = {
  id: "tx",
  date: "2026-12-10",
  description: "Gasto",
  category: "Outros",
  amount: -100,
  type: "Débito",
  responsible: "Ana",
  responsible_id: "user-ana",
  division: "Conjunta 50/50",
  user_id: "user-ana",
  couple_id: "couple-1",
  is_recurring: false,
};

function renderModal(editingTx?: Transaction) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(["cards"], []);
  render(
    <QueryClientProvider client={client}>
      <TransactionModal isOpen onClose={vi.fn()} editingTx={editingTx ?? null} />
    </QueryClientProvider>,
  );
}

const saveEdit = () => screen.getByRole("button", { name: /atualizar lan.amento/i });

describe("classificação no lançamento com O Combinado ligado", () => {
  beforeEach(() => vi.clearAllMocks());

  it("editar aporte em meta não troca a parte por Dia a dia (D6)", async () => {
    const user = userEvent.setup();
    renderModal({ ...base, part: "goal" });

    expect(screen.getByText(/aporte em meta/i)).toBeInTheDocument();
    await user.click(saveEdit());

    await waitFor(() => expect(mocks.update).toHaveBeenCalledTimes(1));
    const changes = mocks.update.mock.calls[0][0];
    expect(changes).not.toHaveProperty("part");
    expect(changes).not.toHaveProperty("owner_id");
    expect(changes.division).toBe("Conjunta 50/50"); // a mesma de antes
  });

  it("editar um 'não é gasto' mantém neutro (D1, D6)", async () => {
    const user = userEvent.setup();
    renderModal({ ...base, part: "neutral", division: "Individual" });

    expect(screen.getByRole("radio", { name: /não é gasto/i })).toBeChecked();
    await user.click(saveEdit());

    await waitFor(() => expect(mocks.update).toHaveBeenCalledTimes(1));
    expect(mocks.update.mock.calls[0][0]).toMatchObject({ part: "neutral", owner_id: null });
  });

  it("item para revisar: pede a escolha antes de salvar, sem chutar Dia a dia (D6)", async () => {
    const user = userEvent.setup();
    renderModal({ ...base, description: "Sofá (3/10)", part: null, installment_count: 10 });

    expect(screen.getByRole("radio", { name: /do casal/i })).not.toBeChecked();
    expect(screen.getByRole("radio", { name: /não é gasto/i })).not.toBeChecked();
    await user.click(saveEdit());
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalled());
    expect(mocks.update).not.toHaveBeenCalled();

    // Parcela do casal: o padrão é Conta fixa (R7), mesmo sem o seletor de parcelas na edição.
    await user.click(screen.getByRole("radio", { name: /do casal/i }));
    expect(screen.getByRole("radio", { name: /conta fixa/i })).toBeChecked();
    await user.click(saveEdit());
    await waitFor(() => expect(mocks.update).toHaveBeenCalledTimes(1));
    expect(mocks.update.mock.calls[0][0]).toMatchObject({ part: "fixed" });
  });

  it("lançamento novo marcado como 'não é gasto' grava neutro (D1)", async () => {
    const user = userEvent.setup();
    renderModal();

    await user.type(screen.getByPlaceholderText(/aluguel, supermercado/i), "Pagamento da fatura");
    const amount = screen.getByPlaceholderText("0,00");
    await user.clear(amount);
    await user.type(amount, "1500");
    await user.click(screen.getByRole("radio", { name: /não é gasto/i }));
    await user.click(screen.getByRole("button", { name: /adicionar lan.amento/i }));

    await waitFor(() => expect(mocks.insert).toHaveBeenCalledTimes(1));
    expect(mocks.insert.mock.calls[0][0]).toMatchObject({
      part: "neutral",
      owner_id: null,
      division: "Individual",
    });
  });
  // Ressalva 1 do QA no PR #10 (f8f56fb): Reembolso sem parte nunca saía de "itens para revisar".
  // R11: reduz o gasto original, no mesmo lugar. A tela pergunta onde estava o gasto devolvido.
  const refund: Transaction = {
    ...base,
    description: "Reembolso do mercado",
    category: "Reembolso",
    amount: 50,
    type: "Entrada",
    part: null,
  };

  it("reembolso sem parte: pergunta onde estava o gasto e grava na mesma parte (R11)", async () => {
    const user = userEvent.setup();
    renderModal(refund);

    expect(screen.getByText(/de onde era o gasto devolvido/i)).toBeInTheDocument();
    expect(screen.getByText(/quem recebeu/i)).toBeInTheDocument();
    await user.click(saveEdit());
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalled());
    expect(mocks.update).not.toHaveBeenCalled();

    await user.click(screen.getByRole("radio", { name: /do casal/i }));
    expect(screen.getByRole("radio", { name: /dia a dia/i })).toBeChecked();
    await user.click(saveEdit());
    await waitFor(() => expect(mocks.update).toHaveBeenCalledTimes(1));
    const changes = mocks.update.mock.calls[0][0];
    expect(changes).toMatchObject({ part: "daily", owner_id: null, type: "Entrada", category: "Reembolso" });
    expect(changes.amount).toBe(50); // positivo: desconta do gasto, não vira gasto
  });

  it("reembolso de gasto pessoal do par: parte pessoal com o mesmo dono (R11)", async () => {
    const user = userEvent.setup();
    renderModal(refund);

    await user.click(screen.getByRole("radio", { name: /pessoal/i }));
    await user.click(screen.getByRole("radio", { name: /beto/i }));
    await user.click(saveEdit());
    await waitFor(() => expect(mocks.update).toHaveBeenCalledTimes(1));
    expect(mocks.update.mock.calls[0][0]).toMatchObject({ part: "personal", owner_id: "user-beto" });
  });

  it("reembolso já classificado abre com a escolha gravada", () => {
    renderModal({ ...refund, part: "fixed" });
    expect(screen.getByRole("radio", { name: /conta fixa/i })).toBeChecked();
  });

  it("entrada que não é reembolso não pergunta a parte e volta a neutro se estava em outra", async () => {
    const user = userEvent.setup();
    renderModal({ ...refund, category: "Salário", part: "daily" });

    expect(screen.queryByText(/de onde era o gasto devolvido/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/do casal ou seu/i)).not.toBeInTheDocument();
    await user.click(saveEdit());
    await waitFor(() => expect(mocks.update).toHaveBeenCalledTimes(1));
    // Editar uma entrada não troca a categoria dela por "Outros ganhos".
    expect(mocks.update.mock.calls[0][0]).toMatchObject({ part: "neutral", owner_id: null, category: "Salário" });
  });
});
