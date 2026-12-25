import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { TransactionModal } from "@/components/transaction-modal";
import type { Transaction } from "@/hooks/use-finance-store";
import { NOTHING_CHANGED } from "@/lib/db-result";

const mocks = vi.hoisted(() => ({
  update: vi.fn(),
  updateResult: { data: [{ id: "tx-3" }] as { id: string }[] | null, error: null as unknown },
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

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
      select: () => Promise.resolve({ data: [{ id: "card-1", name: "Cartão", closing_day: 25 }], error: null }),
      update: (changes: unknown) => {
        mocks.update(changes);
        return { eq: () => ({ select: () => Promise.resolve(mocks.updateResult) }) };
      },
      insert: () => Promise.resolve({ error: null }),
    }),
  },
}));

// Sofá de 3.000 em 10x, compra em 10/12/2026, cartão fecha dia 25: a 3ª parcela pesa em 2027-02.
const parcela3: Transaction = {
  id: "tx-3",
  date: "2026-12-10",
  description: "Sofá (3/10)",
  category: "Outros",
  amount: -300,
  type: "Crédito",
  responsible: "Ana",
  responsible_id: "user-ana",
  division: "Conjunta 50/50",
  user_id: "user-ana",
  couple_id: "couple-1",
  card_id: "card-1",
  billing_date: "2027-02-01",
  is_recurring: false,
};

function renderModal(onClose = vi.fn()) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(["cards"], [{ id: "card-1", name: "Cartão", closing_day: 25 }]);
  render(
    <QueryClientProvider client={client}>
      <TransactionModal isOpen onClose={onClose} editingTx={parcela3} />
    </QueryClientProvider>,
  );
  return onClose;
}

describe("editar lançamento", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.updateResult = { data: [{ id: "tx-3" }], error: null };
  });

  it("mantém a parcela no mês dela e não mexe na recorrência nem em quem criou (D2)", async () => {
    const user = userEvent.setup();
    const onClose = renderModal();

    await user.click(screen.getByRole("button", { name: /atualizar lan.amento/i }));

    await waitFor(() => expect(mocks.update).toHaveBeenCalledTimes(1));
    const changes = mocks.update.mock.calls[0][0];
    expect(changes.billing_date).toBe("2027-02-01");
    expect(changes).not.toHaveProperty("is_recurring");
    expect(changes).not.toHaveProperty("recurrence_rule");
    expect(changes).not.toHaveProperty("recurrence_status");
    expect(changes).not.toHaveProperty("user_id");
    expect(mocks.toastSuccess).toHaveBeenCalledWith("Transação atualizada!");
    expect(onClose).toHaveBeenCalled();
  });

  it("não diz que salvou quando o banco não alterou nenhuma linha", async () => {
    mocks.updateResult = { data: [], error: null };
    const user = userEvent.setup();
    const onClose = renderModal();

    await user.click(screen.getByRole("button", { name: /atualizar lan.amento/i }));

    await waitFor(() => expect(mocks.toastError).toHaveBeenCalled());
    expect(mocks.toastError.mock.calls[0][0]).toBe("Erro ao salvar transação");
    // A pessoa precisa saber por que não salvou, não uma mensagem genérica.
    expect(mocks.toastError.mock.calls[0][1]).toEqual({ description: NOTHING_CHANGED });
    expect(mocks.toastSuccess).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });
});
