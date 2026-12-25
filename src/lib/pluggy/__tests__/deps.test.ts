import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const supa = vi.hoisted(() => ({
  result: { data: null as unknown, error: null as unknown, status: 200 },
  from: vi.fn(),
}));

vi.mock("@/integrations/supabase/client.server", () => {
  const chain = {
    select: () => chain,
    eq: () => chain,
    maybeSingle: async () => supa.result,
    upsert: async () => supa.result,
    delete: () => chain,
    then: (resolve: (v: unknown) => unknown) => resolve(supa.result),
  };
  supa.from.mockImplementation(() => chain);
  return { supabaseAdmin: { from: supa.from } };
});

import { pluggyDeps } from "@/lib/pluggy/deps.server";

const USER = "00000000-0000-0000-0000-00000000000a";

describe("pluggyDeps (ligações reais)", () => {
  beforeEach(() => {
    vi.stubEnv("SUPABASE_URL", "https://exemplo.supabase.co");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "chave-de-teste");
    vi.stubEnv("PLUGGY_CLIENT_ID", "id-de-teste");
    vi.stubEnv("PLUGGY_CLIENT_SECRET", "segredo-de-teste");
    supa.result = { data: { couple_id: "c1" }, error: null, status: 200 };
    supa.from.mockClear();
  });
  afterEach(() => vi.unstubAllEnvs());

  it("sem SUPABASE_SERVICE_ROLE_KEY, avisa pelo nome e nem chama o banco", async () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    await expect(pluggyDeps().store.findCoupleIdForUser(USER)).rejects.toMatchObject({
      code: "db_key_missing",
      diagnosis: { variable: "SUPABASE_SERVICE_ROLE_KEY" },
    });
    expect(supa.from).not.toHaveBeenCalled();
  });

  it("sem SUPABASE_URL, avisa pelo nome", async () => {
    vi.stubEnv("SUPABASE_URL", "");
    await expect(pluggyDeps().store.upsertItem({} as never)).rejects.toMatchObject({
      code: "db_url_missing",
      diagnosis: { variable: "SUPABASE_URL" },
    });
  });

  it("chave recusada pelo Supabase (401) vira db_key_invalid com o status", async () => {
    supa.result = { data: null, error: { message: "Invalid API key", hint: "x" }, status: 401 };
    await expect(pluggyDeps().store.findCoupleIdForUser(USER)).rejects.toMatchObject({
      code: "db_key_invalid",
      diagnosis: { status: 401 },
    });
  });

  it("outro erro ao gravar vira db_error com código e status", async () => {
    supa.result = { data: null, error: { code: "23503", message: "fk" }, status: 409 };
    await expect(pluggyDeps().store.upsertItem({} as never)).rejects.toMatchObject({
      code: "db_error",
      diagnosis: { code: "23503", status: 409 },
    });
  });

  it("lê o casal do perfil quando tudo está certo", async () => {
    await expect(pluggyDeps().store.findCoupleIdForUser(USER)).resolves.toBe("c1");
  });

  it("credencial da Pluggy ausente aponta a variável pelo nome", () => {
    vi.stubEnv("PLUGGY_CLIENT_SECRET", "");
    expect(() => pluggyDeps().api()).toThrow(
      expect.objectContaining({ code: "not_configured", diagnosis: { variable: "PLUGGY_CLIENT_SECRET" } }),
    );
  });
});
