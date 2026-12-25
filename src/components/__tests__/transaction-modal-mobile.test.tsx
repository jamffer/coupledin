import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { TransactionModal } from "@/components/transaction-modal";

// 1ª entrega mobile (mobile-diagnostico.md, item 2), com a chave do Combinado desligada.
const mocks = vi.hoisted(() => ({ inserted: [] as unknown[] }));

vi.mock("@/lib/features", () => ({ COMBINADO_ENABLED: false }));
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ user: { id: "b" } }) }));
vi.mock("@/hooks/use-profile", () => ({
  useProfile: () => ({
    profile: { id: "b", display_name: "Beto", couple_id: "c1" },
    partnerProfile: { id: "a", display_name: "Ana" },
  }),
}));
vi.mock("@/hooks/use-couple-plan", () => ({ useCouplePlan: () => ({ plan: null }) }));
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

describe("TransactionModal no celular (chave desligada)", () => {
  beforeEach(() => {
    mocks.inserted = [];
  });

  it("rola por dentro e abre como folha inferior em tela pequena", () => {
    renderModal();
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveClass("overflow-y-auto", "max-sm:max-h-[92dvh]", "max-sm:bottom-0");
  });

  it("botão de salvar fica preso no rodapé da folha", () => {
    renderModal();
    const save = screen.getByRole("button", { name: /adicionar lançamento/i });
    expect(save.parentElement).toHaveClass("max-sm:sticky", "max-sm:bottom-0");
  });

  it("valor vem primeiro, com teclado decimal e fonte grande", () => {
    renderModal();
    const amount = screen.getByPlaceholderText("0,00");
    expect(amount).toHaveAttribute("type", "text");
    expect(amount).toHaveAttribute("inputmode", "decimal");
    expect(amount).toHaveClass("text-2xl");
    const description = screen.getByPlaceholderText("Ex: Aluguel, Supermercado...");
    expect(amount.compareDocumentPosition(description) & 4).toBeTruthy();
  });

  it("aceita vírgula e grava o mesmo número de antes", async () => {
    renderModal();
    await userEvent.type(screen.getByPlaceholderText("0,00"), "12,50");
    await userEvent.type(screen.getByPlaceholderText("Ex: Aluguel, Supermercado..."), "Padaria");
    await userEvent.click(screen.getByRole("button", { name: /adicionar lançamento/i }));
    expect(mocks.inserted).toHaveLength(1);
    expect(mocks.inserted[0]).toMatchObject({ amount: -12.5, description: "Padaria" });
  });

  it("apagar o valor deixa o campo vazio e pede um valor maior que zero", async () => {
    renderModal();
    const amount = screen.getByPlaceholderText("0,00");
    await userEvent.type(amount, "5");
    await userEvent.clear(amount);
    expect(amount).toHaveValue("");
    await userEvent.type(screen.getByPlaceholderText("Ex: Aluguel, Supermercado..."), "Padaria");
    await userEvent.click(screen.getByRole("button", { name: /adicionar lançamento/i }));
    expect(await screen.findByText("Digite um valor maior que zero.")).toBeInTheDocument();
    expect(mocks.inserted).toHaveLength(0);
  });
});
