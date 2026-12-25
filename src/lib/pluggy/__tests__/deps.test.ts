import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const supa = vi.hoisted(() => ({
  result: { data: null as unknown, error: null as unknown, status: 200 },
  // Respostas em ordem, para funções que fazem várias consultas; vazia usa `result`.
  queue: [] as { data: unknown; error: unknown; status: number }[],
  from: vi.fn(),
  calls: [] as [string, ...unknown[]][],
}));

const sdk = vi.hoisted(() => ({ created: [] as { clientId: string; clientSecret: string }[] }));
vi.mock("pluggy-sdk", () => ({
  PluggyClient: class {
    constructor(public readonly options: { clientId: string; clientSecret: string }) {
      sdk.created.push(options);
    }
  },
}));

vi.mock("@/integrations/supabase/client.server", () => {
  const next = () => supa.queue.shift() ?? supa.result;
  const chain: Record<string, unknown> = {
    select: (...a: unknown[]) => (supa.calls.push(["select", ...a]), chain),
    eq: (...a: unknown[]) => (supa.calls.push(["eq", ...a]), chain),
    in: (...a: unknown[]) => (supa.calls.push(["in", ...a]), chain),
    not: (...a: unknown[]) => (supa.calls.push(["not", ...a]), chain),
    update: (...a: unknown[]) => (supa.calls.push(["update", ...a]), chain),
    insert: (...a: unknown[]) => (supa.calls.push(["insert", ...a]), chain),
    maybeSingle: async () => next(),
    single: async () => next(),
    upsert: (...a: unknown[]) => (supa.calls.push(["upsert", ...a]), chain),
    delete: () => (supa.calls.push(["delete"]), chain),
    then: (resolve: (v: unknown) => unknown) => resolve(next()),
  };
  supa.from.mockImplementation((table: string) => (supa.calls.push(["from", table]), chain));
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
    supa.calls = [];
    supa.queue = [];
    sdk.created = [];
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

  it("conexão do uso pessoal usa a credencial da pessoa dona dela; as outras, a do app", () => {
    const item = "b5c763cb-0952-457b-9936-630f79c5b017";
    vi.stubEnv("PLUGGY_PERSONAL_1_USER_ID", USER);
    vi.stubEnv("PLUGGY_PERSONAL_1_CLIENT_ID", "id-pessoal");
    vi.stubEnv("PLUGGY_PERSONAL_1_CLIENT_SECRET", "segredo-pessoal");
    vi.stubEnv("PLUGGY_PERSONAL_1_ITEM_IDS", item);
    const deps = pluggyDeps();
    deps.api(item);
    deps.api("a5c763cb-0952-457b-9936-630f79c5b016");
    expect(sdk.created.map((c) => c.clientId)).toEqual(["id-pessoal", "id-de-teste"]);
    expect(deps.personalItems?.()).toEqual([{ itemId: item, userId: USER }]);
    expect(JSON.stringify(deps.personalItems?.())).not.toContain("segredo");
  });

  it("só com o uso pessoal configurado, a conexão pessoal funciona sem PLUGGY_CLIENT_ID", () => {
    const item = "b5c763cb-0952-457b-9936-630f79c5b017";
    vi.stubEnv("PLUGGY_CLIENT_ID", "");
    vi.stubEnv("PLUGGY_PERSONAL_1_USER_ID", USER);
    vi.stubEnv("PLUGGY_PERSONAL_1_CLIENT_ID", "id-pessoal");
    vi.stubEnv("PLUGGY_PERSONAL_1_CLIENT_SECRET", "segredo-pessoal");
    vi.stubEnv("PLUGGY_PERSONAL_1_ITEM_IDS", item);
    expect(() => pluggyDeps().api(item)).not.toThrow();
  });

  it("grava as contas e apaga só as do mesmo item que o banco não devolve mais", async () => {
    const ref = { itemId: "item-1", coupleId: "c1", ownerId: USER };
    await pluggyDeps().store.replaceAccounts(ref, [{ account_id: "acc-1" } as never]);
    expect(supa.from).toHaveBeenCalledWith("pluggy_accounts");
    expect(supa.calls).toContainEqual(["upsert", [{ account_id: "acc-1" }], { onConflict: "account_id" }]);
    expect(supa.calls).toContainEqual(["eq", "item_id", "item-1"]);
    expect(supa.calls).toContainEqual(["not", "account_id", "in", '("acc-1")']);
  });

  it("lista de contas vazia não apaga nada", async () => {
    const ref = { itemId: "item-1", coupleId: "c1", ownerId: USER };
    await pluggyDeps().store.replaceAccounts(ref, []);
    expect(supa.calls.some(([name]) => name === "delete")).toBe(false);
  });

  it("lista de investimentos vazia (tudo resgatado) apaga os investimentos do item", async () => {
    const ref = { itemId: "item-1", coupleId: "c1", ownerId: USER };
    await pluggyDeps().store.replaceInvestments(ref, []);
    expect(supa.from).toHaveBeenCalledWith("pluggy_investments");
    expect(supa.calls).toContainEqual(["delete"]);
    expect(supa.calls).toContainEqual(["eq", "item_id", "item-1"]);
    expect(supa.calls.some(([name]) => name === "upsert" || name === "not")).toBe(false);
  });

  it("fila Revisar: grava só os lançamentos novos num lote em nome do dono da conexão", async () => {
    const ref = { itemId: "item-1", coupleId: "c1", ownerId: USER };
    const row = (id: string) => ({
      couple_id: "c1",
      external_id: `pluggy:${id}`,
      date: "2026-12-20",
      description: "Padaria",
      amount: -12.5,
      target: "account" as const,
      card_id: null,
      responsible_id: USER,
      pluggy_account_id: "bank-1",
      hint: null,
    });
    supa.queue = [
      { data: [{ external_id: "pluggy:velho" }], error: null, status: 200 }, // já na fila
      { data: { id: "lote-1" }, error: null, status: 201 }, // lote criado
      { data: [{ id: "i1" }], error: null, status: 201 }, // itens gravados
    ];
    const added = await pluggyDeps().store.addImportItems(ref, "Open Finance: Banco", [
      row("velho"),
      row("novo"),
    ]);
    expect(added).toBe(1);
    expect(supa.calls).toContainEqual([
      "insert",
      {
        couple_id: "c1",
        created_by: USER,
        file_name: "Open Finance: Banco",
        target: "account",
        item_count: 1,
      },
    ]);
    const upsert = supa.calls.find((c) => c[0] === "upsert") as [string, { external_id: string; batch_id: string }[], unknown];
    expect(upsert[1].map((r) => r.external_id)).toEqual(["pluggy:novo"]);
    expect(upsert[1][0].batch_id).toBe("lote-1");
    expect(upsert[2]).toEqual({ onConflict: "couple_id,external_id", ignoreDuplicates: true });
  });

  it("fila Revisar: nada novo, não cria lote", async () => {
    const ref = { itemId: "item-1", coupleId: "c1", ownerId: USER };
    supa.queue = [{ data: [{ external_id: "pluggy:velho" }], error: null, status: 200 }];
    const added = await pluggyDeps().store.addImportItems(ref, "X", [
      { external_id: "pluggy:velho" } as never,
    ]);
    expect(added).toBe(0);
    expect(supa.calls.some((c) => c[0] === "insert")).toBe(false);
  });

  it("cartões ligados: devolve conta do banco → cartão do app", async () => {
    supa.queue = [{ data: [{ account_id: "card-1", card_id: "app-1" }], error: null, status: 200 }];
    expect(await pluggyDeps().store.linkedCards("item-1")).toEqual({ "card-1": "app-1" });
  });
});
