import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { useUpdateGoal, type Goal } from "@/hooks/use-goals";

const mocks = vi.hoisted(() => ({ update: vi.fn(), success: vi.fn() }));

vi.mock("@/hooks/use-profile", () => ({
  useProfile: () => ({ profile: { id: "user-1", couple_id: "couple-1" } }),
}));
vi.mock("sonner", () => ({ toast: { success: mocks.success, error: vi.fn() } }));
vi.mock("@/integrations/supabase/client", () => {
  const done = { data: { id: "goal-1" }, error: null };
  const chain: Record<string, unknown> = {
    then: (resolve: (value: unknown) => void) => resolve(done),
  };
  for (const method of ["eq", "select", "single", "delete"]) chain[method] = () => chain;
  chain.update = (values: unknown) => {
    mocks.update(values);
    return chain;
  };
  return { supabase: { from: () => chain } };
});

describe("useUpdateGoal", () => {
  it("não toca no valor guardado quando ele não foi editado", async () => {
    const client = new QueryClient();
    client.setQueryData(["goals", "couple-1"], [{ id: "goal-1", saved_amount: 300 }]);
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => useUpdateGoal(), { wrapper });

    act(() => result.current.mutate({ id: "goal-1", title: "Casa", target_amount: 1000 }));

    await waitFor(() => expect(mocks.success).toHaveBeenCalled());
    expect(mocks.update.mock.calls[0][0]).not.toHaveProperty("saved_amount");
    expect(client.getQueryData<Goal[]>(["goals", "couple-1"])?.[0].saved_amount).toBe(300);
  });
});
