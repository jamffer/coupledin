import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useCoupleTransactions } from "@/hooks/use-couple-transactions";

const mocks = vi.hoisted(() => ({
  eq: vi.fn(),
  rows: [] as unknown[],
  profile: { id: "a", couple_id: "c1" } as { id: string; couple_id: string | null },
}));

vi.mock("@/hooks/use-profile", () => ({
  useProfile: () => ({ profile: mocks.profile }),
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => ({
      select: () => {
        const chain = {
          eq: (col: string, val: unknown) => {
            mocks.eq(col, val);
            return chain;
          },
          order: () => Promise.resolve({ data: mocks.rows, error: null }),
        };
        return chain;
      },
    }),
  },
}));

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

describe("useCoupleTransactions", () => {
  beforeEach(() => {
    mocks.eq.mockReset();
    mocks.rows = [{ id: "t1", amount: -10, date: "2026-12-01" }];
    mocks.profile = { id: "a", couple_id: "c1" };
  });

  it("busca no banco os lançamentos do casal, sem depender de outra tela ter carregado antes", async () => {
    const { result } = renderHook(() => useCoupleTransactions(), { wrapper });
    await waitFor(() => expect(result.current.data).toHaveLength(1));
    expect(mocks.eq).toHaveBeenCalledWith("couple_id", "c1");
  });

  it("lista vazia do banco vira lista vazia (o último lançamento excluído some)", async () => {
    mocks.rows = [];
    const { result } = renderHook(() => useCoupleTransactions(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual([]);
  });

  it("sem casal não busca nada", () => {
    mocks.profile = { id: "a", couple_id: null };
    const { result } = renderHook(() => useCoupleTransactions(), { wrapper });
    expect(result.current.fetchStatus).toBe("idle");
    expect(mocks.eq).not.toHaveBeenCalled();
  });
});
