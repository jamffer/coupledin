import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useCoupleSettings } from "@/hooks/use-couple-settings";

type Result = { data: unknown; error: unknown };

const mocks = vi.hoisted(() => ({
  read: vi.fn(),
  write: vi.fn(),
  update: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
}));

vi.mock("@/hooks/use-profile", () => ({
  useProfile: () => ({ profile: { id: "user-1", couple_id: "couple-1" } }),
}));
vi.mock("sonner", () => ({ toast: { success: mocks.success, error: mocks.error } }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => ({
      select: () => ({ eq: () => ({ single: mocks.read }) }),
      update: (values: unknown) => {
        mocks.update(values);
        // Sem .select().single(), o PostgREST responde sem erro mesmo com 0 linhas.
        const silent = Promise.resolve({ data: null, error: null });
        return {
          eq: () => Object.assign(silent, { select: () => ({ single: mocks.write }) }),
        };
      },
    }),
  },
}));

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return renderHook(() => useCoupleSettings(), { wrapper });
}

const newSettings = { divisionModel: "proportional", incomes: { "user-1": 6000 } };

describe("useCoupleSettings", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.read.mockResolvedValue({ data: { settings: newSettings }, error: null } as Result);
  });

  it("mostra erro quando nenhuma linha é alterada", async () => {
    mocks.write.mockResolvedValue({ data: null, error: { code: "PGRST116" } } as Result);
    const { result } = setup();
    await waitFor(() => expect(result.current.settings).toBeDefined());

    act(() => result.current.useUpdateCoupleSettings.mutate(newSettings));

    await waitFor(() =>
      expect(mocks.error).toHaveBeenCalledWith("Não foi possível salvar. Tente novamente."),
    );
    expect(mocks.success).not.toHaveBeenCalled();
  });

  it("não grava antes de as configurações carregarem", async () => {
    mocks.read.mockReturnValue(new Promise(() => {}));
    mocks.write.mockResolvedValue({ data: { id: "couple-1" }, error: null } as Result);
    const { result } = setup();

    await act(async () => {
      await expect(
        result.current.useUpdateCoupleSettings.mutateAsync(newSettings),
      ).rejects.toThrow();
    });

    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("confirma quando a linha é alterada", async () => {
    mocks.write.mockResolvedValue({ data: { id: "couple-1" }, error: null } as Result);
    const { result } = setup();
    await waitFor(() => expect(result.current.settings).toBeDefined());

    act(() => result.current.useUpdateCoupleSettings.mutate(newSettings));

    await waitFor(() => expect(mocks.success).toHaveBeenCalled());
    expect(mocks.update).toHaveBeenCalledWith({ settings: newSettings });
    expect(mocks.error).not.toHaveBeenCalled();
  });
});
