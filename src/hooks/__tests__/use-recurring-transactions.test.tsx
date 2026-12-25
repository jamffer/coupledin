import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useRecurringTransactions } from "@/hooks/use-recurring-transactions";

const mocks = vi.hoisted(() => ({
  upsert: vi.fn(),
  upsertResult: { error: null as unknown },
  toastError: vi.fn(),
}));

const template = {
  id: "tpl-1",
  description: "Aluguel",
  notes: null,
  amount: -2500,
  date: "2026-11-05",
  category: "Moradia",
  responsible: "Ana",
  responsible_id: "a",
  division: "Conjunta 50/50",
  type: "Débito",
  user_id: "a",
  couple_id: "c1",
  card_id: null,
  recurrence_day: 5,
  recurrence_status: "active",
};

vi.mock("sonner", () => ({ toast: { error: mocks.toastError, success: vi.fn() } }));
vi.mock("@/hooks/use-profile", () => ({
  useProfile: () => ({ profile: { id: "b", couple_id: "c1" } }),
}));
vi.mock("@/integrations/supabase/client", () => {
  const select = () => {
    const chain = {
      eq: () => chain,
      is: () => chain,
      order: () => Promise.resolve({ data: [template], error: null }),
    };
    return chain;
  };
  return {
    supabase: {
      from: () => ({
        select,
        upsert: (payload: unknown) => {
          mocks.upsert(payload);
          return Promise.resolve(mocks.upsertResult);
        },
      }),
    },
  };
});

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

describe("useRecurringTransactions", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-10T15:00:00Z") });
    mocks.upsert.mockReset();
    mocks.toastError.mockReset();
    mocks.upsertResult = { error: null };
  });
  afterEach(() => vi.useRealTimers());

  it("o parceiro que abre o app gera a conta fixa em nome dele, mantendo quem paga", async () => {
    renderHook(() => useRecurringTransactions(), { wrapper });
    await waitFor(() => expect(mocks.upsert).toHaveBeenCalled());
    expect(mocks.upsert.mock.calls[0][0]).toMatchObject({
      user_id: "b",
      responsible_id: "a",
      recurrence_parent_id: "tpl-1",
      generated_for_month: "2026-12-01",
      date: "2026-12-05",
    });
    expect(mocks.toastError).not.toHaveBeenCalled();
  });

  it("falha ao gerar avisa em português em vez de sumir em silêncio", async () => {
    mocks.upsertResult = { error: { message: "new row violates row-level security policy" } };
    renderHook(() => useRecurringTransactions(), { wrapper });
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalled());
    expect(mocks.toastError.mock.calls[0][0]).toBe("Não conseguimos gerar as contas fixas deste mês.");
  });
});
