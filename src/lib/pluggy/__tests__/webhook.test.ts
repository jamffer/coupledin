import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  PLUGGY_WEBHOOK_HEADER,
  handlePluggyWebhook,
  type WebhookDeps,
} from "@/lib/pluggy/webhook.server";

const SIGNING_SECRET = "whsec_" + "a".repeat(64);
const NOW = new Date("2026-12-28T12:00:00Z");

function sign(body: string, secret = SIGNING_SECRET, at = NOW) {
  const t = Math.floor(at.getTime() / 1000);
  const v1 = createHmac("sha256", secret).update(`${t}.`).update(body).digest("hex");
  return `t=${t},v1=${v1}`;
}

function request(body: string, headers: Record<string, string> = {}) {
  return new Request("https://example.test/api/pluggy/webhook", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body,
  });
}

const itemCreated = JSON.stringify({
  event: "item/created",
  eventId: "d876fd7c-e9bd-4c4c-bd46-cc96c62aac29",
  itemId: "a5c763cb-0952-457b-9936-630f79c5b016",
  triggeredBy: "USER",
  clientUserId: "segredo-do-usuario",
});

function makeDeps(overrides: Partial<WebhookDeps> = {}) {
  const scheduled: Promise<unknown>[] = [];
  const deps: WebhookDeps = {
    signingSecrets: [SIGNING_SECRET],
    headerSecret: undefined,
    now: () => NOW,
    schedule: vi.fn((p: Promise<unknown>) => {
      scheduled.push(p);
    }),
    process: vi.fn(async () => {}),
    ...overrides,
  };
  return { deps, scheduled };
}

describe("handlePluggyWebhook", () => {
  let logs: string[];

  beforeEach(() => {
    logs = [];
    const capture = (...args: unknown[]) => {
      logs.push(args.map((a) => (typeof a === "string" ? a : JSON.stringify(a))).join(" "));
    };
    vi.spyOn(console, "log").mockImplementation(capture);
    vi.spyOn(console, "info").mockImplementation(capture);
    vi.spyOn(console, "warn").mockImplementation(capture);
    vi.spyOn(console, "error").mockImplementation(capture);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("recusa com 503 quando nenhum segredo está configurado (falha fechada)", async () => {
    const { deps } = makeDeps({ signingSecrets: [], headerSecret: undefined });
    const res = await handlePluggyWebhook(request(itemCreated), deps);
    expect(res.status).toBe(503);
    expect(deps.schedule).not.toHaveBeenCalled();
  });

  it("recusa com 401 sem assinatura", async () => {
    const { deps } = makeDeps();
    const res = await handlePluggyWebhook(request(itemCreated), deps);
    expect(res.status).toBe(401);
    expect(deps.schedule).not.toHaveBeenCalled();
  });

  it("recusa com 401 assinatura de outro segredo", async () => {
    const { deps } = makeDeps();
    const res = await handlePluggyWebhook(
      request(itemCreated, { "x-pluggy-signature": sign(itemCreated, "whsec_" + "b".repeat(64)) }),
      deps,
    );
    expect(res.status).toBe(401);
  });

  it("recusa com 401 assinatura antiga (mais de 5 minutos)", async () => {
    const { deps } = makeDeps();
    const old = new Date(NOW.getTime() - 6 * 60 * 1000);
    const res = await handlePluggyWebhook(
      request(itemCreated, { "x-pluggy-signature": sign(itemCreated, SIGNING_SECRET, old) }),
      deps,
    );
    expect(res.status).toBe(401);
  });

  it("recusa com 401 corpo alterado depois de assinado", async () => {
    const { deps } = makeDeps();
    const tampered = itemCreated.replace("item/created", "item/deleted");
    const res = await handlePluggyWebhook(
      request(tampered, { "x-pluggy-signature": sign(itemCreated) }),
      deps,
    );
    expect(res.status).toBe(401);
  });

  it("aceita assinatura válida, responde já e processa depois", async () => {
    let finish!: () => void;
    const process = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    const { deps, scheduled } = makeDeps({ process });

    const res = await handlePluggyWebhook(
      request(itemCreated, { "x-pluggy-signature": sign(itemCreated) }),
      deps,
    );

    // Respondeu sem esperar o processamento terminar.
    expect(res.status).toBe(200);
    expect(deps.schedule).toHaveBeenCalledTimes(1);
    expect(process).toHaveBeenCalledWith({
      event: "item/created",
      itemId: "a5c763cb-0952-457b-9936-630f79c5b016",
    });
    finish();
    await Promise.all(scheduled);
  });

  it("aceita o segredo de cabeçalho configurado no painel da Pluggy", async () => {
    const { deps } = makeDeps({ signingSecrets: [], headerSecret: "segredo-forte" });
    const ok = await handlePluggyWebhook(
      request(itemCreated, { [PLUGGY_WEBHOOK_HEADER]: "segredo-forte" }),
      deps,
    );
    expect(ok.status).toBe(200);

    const wrong = await handlePluggyWebhook(
      request(itemCreated, { [PLUGGY_WEBHOOK_HEADER]: "segredo-fraco" }),
      deps,
    );
    expect(wrong.status).toBe(401);
    expect(deps.schedule).toHaveBeenCalledTimes(1);
  });

  it("com assinatura configurada, o cabeçalho sozinho não basta", async () => {
    const { deps } = makeDeps({ headerSecret: "segredo-forte" });
    const res = await handlePluggyWebhook(
      request(itemCreated, { [PLUGGY_WEBHOOK_HEADER]: "segredo-forte" }),
      deps,
    );
    expect(res.status).toBe(401);
  });

  it("recusa com 400 um corpo que não é JSON", async () => {
    const { deps } = makeDeps();
    const body = "não é json";
    const res = await handlePluggyWebhook(
      request(body, { "x-pluggy-signature": sign(body) }),
      deps,
    );
    expect(res.status).toBe(400);
    expect(deps.schedule).not.toHaveBeenCalled();
  });

  it("recusa com 400 um evento de item sem itemId", async () => {
    const { deps } = makeDeps();
    const body = JSON.stringify({ event: "item/updated" });
    const res = await handlePluggyWebhook(
      request(body, { "x-pluggy-signature": sign(body) }),
      deps,
    );
    expect(res.status).toBe(400);
  });

  it("recusa com 413 um corpo grande demais", async () => {
    const { deps } = makeDeps();
    const body = JSON.stringify({ event: "item/updated", pad: "x".repeat(70_000) });
    const res = await handlePluggyWebhook(
      request(body, { "x-pluggy-signature": sign(body) }),
      deps,
    );
    expect(res.status).toBe(413);
  });

  it("responde 200 e ignora eventos que o app ainda não usa", async () => {
    const { deps } = makeDeps();
    const body = JSON.stringify({ event: "connector/status_updated", data: {} });
    const res = await handlePluggyWebhook(
      request(body, { "x-pluggy-signature": sign(body) }),
      deps,
    );
    expect(res.status).toBe(200);
    expect(deps.schedule).not.toHaveBeenCalled();
  });

  it("transactions/created e transactions/updated agendam a leitura do item", async () => {
    for (const event of ["transactions/created", "transactions/updated"]) {
      const { deps } = makeDeps();
      const body = JSON.stringify({ event, itemId: "item-1", transactionIds: [] });
      const res = await handlePluggyWebhook(
        request(body, { "x-pluggy-signature": sign(body) }),
        deps,
      );
      expect(res.status).toBe(200);
      expect(deps.schedule).toHaveBeenCalled();
    }
  });

  it("uma falha no processamento não vira erro solto e não vaza o conteúdo no log", async () => {
    const process = vi.fn(async () => {
      throw new Error("falhou");
    });
    const { deps, scheduled } = makeDeps({ process });
    const res = await handlePluggyWebhook(
      request(itemCreated, { "x-pluggy-signature": sign(itemCreated) }),
      deps,
    );
    expect(res.status).toBe(200);
    await expect(Promise.all(scheduled)).resolves.toBeDefined();
    expect(logs.length).toBeGreaterThan(0);
    for (const line of logs) {
      expect(line).not.toContain("segredo-do-usuario");
      expect(line).not.toContain("triggeredBy");
      expect(line).not.toContain(SIGNING_SECRET);
    }
  });
});
