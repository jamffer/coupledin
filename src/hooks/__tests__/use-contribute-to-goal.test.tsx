import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useContributeToGoal } from "@/hooks/use-goals";

const mocks = vi.hoisted(() => {
  process.env.TZ = "America/Sao_Paulo";
  return { rpc: vi.fn(), from: vi.fn(), success: vi.fn(), error: vi.fn() };
});

vi.mock("@/hooks/use-profile", () => ({
  useProfile: () => ({ profile: { id: "user-1", couple_id: "couple-1" } }),
}));
vi.mock("sonner", () => ({ toast: { success: mocks.success, error: mocks.error } }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { rpc: mocks.rpc, from: mocks.from },
}));

const goalsKey = ["goals", "couple-1"];

function setup() {
  const client = new QueryClient();
  client.setQueryData(goalsKey, [{ id: "goal-1", saved_amount: 100 }]);
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, ...renderHook(() => useContributeToGoal(), { wrapper }) };
}

describe("useContributeToGoal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-25T15:00:00Z") });
    mocks.rpc.mockResolvedValue({ data: 400, error: null });
    mocks.from.mockImplementation(() => {
      throw new Error("o aporte não deveria gravar direto em tabelas");
    });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("grava o aporte pela função do banco", async () => {
    const { result } = setup();

    act(() => result.current.mutate({ goalId: "goal-1", amount: 300 }));

    await waitFor(() => expect(mocks.success).toHaveBeenCalled());
    expect(mocks.rpc).toHaveBeenCalledWith("contribute_to_goal", {
      p_goal_id: "goal-1",
      p_amount: 300,
      p_date: "2026-12-25",
    });
    expect(mocks.from).not.toHaveBeenCalled();
  });

  it("usa a data local à noite", async () => {
    vi.setSystemTime(new Date("2026-12-26T01:00:00Z"));
    const { result } = setup();

    act(() => result.current.mutate({ goalId: "goal-1", amount: 300 }));

    await waitFor(() => expect(mocks.rpc).toHaveBeenCalled());
    expect(mocks.rpc.mock.calls[0][1].p_date).toBe("2026-12-25");
  });

  it("desfaz o valor na tela quando falha", async () => {
    let fail: (value: unknown) => void = () => {};
    mocks.rpc.mockReturnValue(new Promise((resolve) => (fail = resolve)));
    const { client, result } = setup();
    const saved = () => client.getQueryData<{ saved_amount: number }[]>(goalsKey)?.[0].saved_amount;

    act(() => result.current.mutate({ goalId: "goal-1", amount: 300 }));
    await waitFor(() => expect(saved()).toBe(400));

    act(() => fail({ data: null, error: new Error("goal not found") }));

    await waitFor(() =>
      expect(mocks.error).toHaveBeenCalledWith("Erro ao realizar aporte", {
        description: "Esta meta não existe mais.",
      }),
    );
    expect(saved()).toBe(100);
  });
});
