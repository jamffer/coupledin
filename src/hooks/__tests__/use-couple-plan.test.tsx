import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useCouplePlan } from "@/hooks/use-couple-plan";

type Call = { method: string; args: unknown[] };

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  from: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
  calls: [] as { table: string; chain: { method: string; args: unknown[] }[] }[],
  rows: {} as Record<string, unknown[]>,
  enabled: true,
}));

vi.mock("@/hooks/use-profile", () => ({
  useProfile: () => ({ profile: { id: "b", couple_id: "couple-1" } }),
}));
vi.mock("@/lib/features", () => ({
  get COMBINADO_ENABLED() {
    return mocks.enabled;
  },
}));
vi.mock("sonner", () => ({ toast: { success: mocks.success, error: mocks.error } }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { rpc: mocks.rpc, from: mocks.from },
}));

// Consulta encadeada do supabase-js: guarda cada chamada e resolve com as linhas do status pedido.
function fakeFrom(table: string) {
  const chain: Call[] = [];
  mocks.calls.push({ table, chain });
  const builder: Record<string, unknown> = {};
  for (const method of ["select", "eq", "gt", "order", "limit", "maybeSingle", "single"]) {
    builder[method] = (...args: unknown[]) => {
      chain.push({ method, args });
      return builder;
    };
  }
  builder.then = (resolve: (value: unknown) => void) => {
    const status = chain.find((c) => c.method === "eq" && c.args[0] === "status")?.args[1];
    const key = table === "couples" || table === "profiles" ? table : String(status);
    resolve({ data: mocks.rows[key] ?? [], error: null });
  };
  return builder;
}

const plan = (over: Record<string, unknown> = {}) => ({
  id: "p1",
  couple_id: "couple-1",
  starts_month: "2026-12-01",
  status: "active",
  proposed_by: "a",
  model: "proportional",
  fixed_cents: 100_000,
  daily_cents: 50_000,
  future_cents: 20_000,
  incomes: { a: 300_000, b: 200_000 },
  ...over,
});

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { ...renderHook(() => useCouplePlan(), { wrapper }), client };
}

describe("useCouplePlan", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.calls.length = 0;
    mocks.rows = {};
    mocks.enabled = true;
    // 22h de 31/12 em Brasília: em UTC já é janeiro.
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-01-01T01:00:00Z") });
    mocks.from.mockImplementation(fakeFrom);
    mocks.rpc.mockImplementation(async (name: string) =>
      name === "get_couple_plan_for_month"
        ? { data: [plan()], error: null }
        : { data: null, error: null },
    );
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("lê o plano do mês de Brasília pela função do banco, nunca por status ativo único", async () => {
    mocks.rows.active = [plan({ id: "p2", starts_month: "2027-02-01" })];
    const { result } = setup();

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.currentMonth).toBe("2026-12");
    expect(mocks.rpc).toHaveBeenCalledWith("get_couple_plan_for_month", {
      p_month: "2026-12-01",
    });
    expect(result.current.plan?.id).toBe("p1");
    // O próximo plano já aceito aparece separado, sem substituir o deste mês.
    expect(result.current.upcoming?.id).toBe("p2");
    const active = mocks.calls.find((c) =>
      c.chain.some((x) => x.method === "eq" && x.args[1] === "active"),
    );
    expect(active?.chain).toContainEqual({ method: "gt", args: ["starts_month", "2026-12-01"] });
    expect(mocks.calls.flatMap((c) => c.chain).some((x) => x.method === "maybeSingle")).toBe(
      false,
    );
  });

  it("lê quem criou o espaço para o centavo do arredondamento", async () => {
    mocks.rows.couples = [{ created_by: "b" }];
    mocks.rows.profiles = [
      { id: "a", created_at: "2026-01-01T00:00:00Z" },
      { id: "b", created_at: "2026-02-01T00:00:00Z" },
    ];
    const { result } = setup();
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.creatorId).toBe("b");
    const couples = mocks.calls.find((c) => c.table === "couples");
    expect(couples?.chain).toContainEqual({ method: "select", args: ["created_by"] });
    expect(couples?.chain).toContainEqual({ method: "eq", args: ["id", "couple-1"] });
  });

  it("sem quem criou o espaço, usa quem entrou primeiro, como o banco (QA R4)", async () => {
    mocks.rows.couples = [{ created_by: null }];
    mocks.rows.profiles = [
      { id: "b", created_at: "2026-02-01T00:00:00Z" },
      { id: "a", created_at: "2026-01-01T00:00:00Z" },
    ];
    const { result } = setup();
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.creatorId).toBe("a");
    const profiles = mocks.calls.find((c) => c.table === "profiles");
    expect(profiles?.chain).toContainEqual({ method: "eq", args: ["couple_id", "couple-1"] });
  });

  it("chave desligada: não consulta o banco", async () => {
    mocks.enabled = false;
    const { result } = setup();
    await new Promise((r) => setTimeout(r, 20));
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(mocks.from).not.toHaveBeenCalled();
    expect(result.current.plan).toBeNull();
  });

  it("sem plano no mês: plan nulo", async () => {
    mocks.rpc.mockResolvedValue({ data: [], error: null });
    const { result } = setup();
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.plan).toBeNull();
    expect(result.current.proposal).toEqual({ kind: "none" });
  });

  it("proposta de mês passado: reenvia os mesmos valores para o mês atual", async () => {
    mocks.rows.proposed = [plan({ id: "p3", status: "proposed", starts_month: "2026-11-01" })];
    const { result } = setup();
    await waitFor(() => expect(result.current.proposal.kind).toBe("expired"));

    act(() => result.current.resend.mutate());
    await waitFor(() => expect(mocks.success).toHaveBeenCalled());
    expect(mocks.rpc).toHaveBeenCalledWith("propose_couple_plan", {
      p_starts_month: "2026-12-01",
      p_model: "proportional",
      p_fixed_cents: 100_000,
      p_daily_cents: 50_000,
      p_future_cents: 20_000,
      p_incomes: { a: 300_000, b: 200_000 },
    });
  });

  it("dispensar proposta vencida usa reject_couple_plan", async () => {
    mocks.rows.proposed = [plan({ id: "p3", status: "proposed", starts_month: "2026-11-01" })];
    const { result } = setup();
    await waitFor(() => expect(result.current.proposal.kind).toBe("expired"));

    act(() => result.current.reject.mutate("p3"));
    await waitFor(() => expect(mocks.success).toHaveBeenCalled());
    expect(mocks.rpc).toHaveBeenCalledWith("reject_couple_plan", { p_plan_id: "p3" });
  });

  it("aceitar mostra o erro do banco em português", async () => {
    mocks.rows.proposed = [plan({ id: "p4", status: "proposed", starts_month: "2026-12-01" })];
    mocks.rpc.mockImplementation(async (name: string) =>
      name === "accept_couple_plan"
        ? { data: null, error: { message: "plan not found", code: "P0001" } }
        : { data: [], error: null },
    );
    const { result } = setup();
    await waitFor(() => expect(result.current.proposal.kind).toBe("needs_answer"));

    act(() => result.current.accept.mutate("p4"));
    await waitFor(() =>
      expect(mocks.error).toHaveBeenCalledWith(
        "Essa proposta não está mais pendente. Atualize a tela.",
      ),
    );
    expect(mocks.rpc).toHaveBeenCalledWith("accept_couple_plan", { p_plan_id: "p4" });
  });

  it("aceitar recarrega as configurações antigas, que o banco atualiza no mês atual", async () => {
    mocks.rows.proposed = [plan({ id: "p5", status: "proposed", starts_month: "2026-12-01" })];
    mocks.rpc.mockImplementation(async () => ({ data: null, error: null }));
    const { result, client } = setup();
    const invalidate = vi.spyOn(client, "invalidateQueries");
    await waitFor(() => expect(result.current.proposal.kind).toBe("needs_answer"));

    act(() => result.current.accept.mutate("p5"));
    await waitFor(() => expect(mocks.success).toHaveBeenCalled());
    const keys = invalidate.mock.calls.map(([filters]) => filters?.queryKey?.[0]);
    expect(keys).toContain("coupleSettings");
  });

  it("propor manda o mês escolhido e os valores em centavos", async () => {
    const { result } = setup();
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    act(() =>
      result.current.propose.mutate({
        startsMonth: "2027-01",
        model: "equal",
        fixed: 1,
        daily: 2,
        future: 3,
        incomes: { a: 10, b: 20 },
      }),
    );
    await waitFor(() => expect(mocks.success).toHaveBeenCalled());
    expect(mocks.rpc).toHaveBeenCalledWith("propose_couple_plan", {
      p_starts_month: "2027-01-01",
      p_model: "equal",
      p_fixed_cents: 1,
      p_daily_cents: 2,
      p_future_cents: 3,
      p_incomes: { a: 10, b: 20 },
    });
  });
});
