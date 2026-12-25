import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useCombinado } from "@/hooks/use-combinado";
import { computeFreeNow, planFromRow } from "@/lib/combinado";

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  from: vi.fn(),
  tables: {} as Record<string, unknown[]>,
  failTable: null as string | null,
  queried: [] as string[],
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
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { rpc: mocks.rpc, from: mocks.from },
}));

function fakeFrom(table: string) {
  mocks.queried.push(table);
  const builder: Record<string, unknown> = {};
  for (const method of ["select", "eq", "gte", "lt", "or", "order", "limit"]) {
    builder[method] = () => builder;
  }
  builder.then = (resolve: (value: unknown) => void) =>
    resolve(
      mocks.failTable === table
        ? { data: null, error: { message: "boom" } }
        : { data: mocks.tables[table] ?? [], error: null },
    );
  return builder;
}

const planRow = (over: Record<string, unknown> = {}) => ({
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

const tx = (over: Record<string, unknown>) => ({
  id: "t",
  amount: -100,
  type: "Débito",
  part: "daily",
  owner_id: null,
  responsible_id: "a",
  date: "2026-12-10",
  billing_date: "2026-12-01",
  card_id: null,
  description: "Mercado",
  installment_index: null,
  installment_count: null,
  ...over,
});

function setup(month = "2026-12") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return renderHook(() => useCombinado(month), { wrapper });
}

describe("useCombinado", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.enabled = true;
    mocks.failTable = null;
    mocks.queried = [];
    mocks.tables = {
      couples: [{ created_by: "a" }],
      cards: [],
      goal_contributions: [{ contributor_id: "b", amount: 50, date: "2026-12-05" }],
      transactions: [
        tx({ id: "t1" }),
        tx({ id: "t2", part: "personal", owner_id: "b", amount: -40 }),
        tx({ id: "t3", part: null }),
        tx({ id: "t4", part: "personal", owner_id: "ex-membro" }),
      ],
    };
    mocks.from.mockImplementation(fakeFrom);
    mocks.rpc.mockResolvedValue({ data: [planRow()], error: null });
  });

  it("dá o mesmo resultado do cálculo puro e manda o que não dá para ler para Revisar", async () => {
    const { result } = setup();
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(mocks.rpc).toHaveBeenCalledWith("get_couple_plan_for_month", { p_month: "2026-12-01" });

    const plan = planFromRow(planRow() as never, "a");
    const expected = computeFreeNow({
      plan,
      month: "2026-12",
      contributions: { a: 0, b: 5000 },
      entries: [
        { id: "t1", amount: 10000, part: "daily", payer: "a", month: "2026-12", purchaseDate: "2026-12-10" },
        {
          id: "t2",
          amount: 4000,
          part: "personal",
          owner: "b",
          payer: "a",
          month: "2026-12",
          purchaseDate: "2026-12-10",
        },
      ],
    });
    expect(result.current.data?.result).toEqual(expected);
    expect(result.current.data?.review).toEqual(["t3", "t4"]);
    expect(result.current.data?.plan.people).toEqual(["a", "b"]);
    expect(result.current.data?.descriptions.t1).toBe("Mercado");
  });

  it("Revisar conta só o que pesa no mês mostrado", async () => {
    mocks.tables.transactions = [
      tx({ id: "t1", part: null }),
      tx({ id: "nov", part: null, date: "2026-11-10", billing_date: "2026-11-01" }),
      tx({ id: "jan", part: "personal", owner_id: "ex", date: "2027-01-03", billing_date: "2027-01-01" }),
      tx({ id: "ruim", part: null, date: "" }),
    ];
    const { result } = setup();
    await waitFor(() => expect(result.current.status).toBe("ready"));
    // Sem data legível não dá para saber o mês: entra, para não sumir.
    expect(result.current.data?.review).toEqual(["t1", "ruim"]);
  });

  it("sem plano no mês: estado no_plan, sem número", async () => {
    mocks.rpc.mockResolvedValue({ data: [], error: null });
    const { result } = setup();
    await waitFor(() => expect(result.current.status).toBe("no_plan"));
    expect(result.current.data).toBeNull();
  });

  it("plano sem renda: estado no_income em vez de quebrar", async () => {
    mocks.rpc.mockResolvedValue({ data: [planRow({ incomes: { a: 0, b: 0 } })], error: null });
    const { result } = setup();
    await waitFor(() => expect(result.current.status).toBe("no_income"));
  });

  it("erro do banco: estado error", async () => {
    mocks.failTable = "transactions";
    const { result } = setup();
    await waitFor(() => expect(result.current.status).toBe("error"));
  });

  it("com a chave desligada não consulta nada", async () => {
    mocks.enabled = false;
    const { result } = setup();
    await new Promise((r) => setTimeout(r, 20));
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(mocks.queried).toEqual([]);
    expect(result.current.status).toBe("disabled");
  });
});
