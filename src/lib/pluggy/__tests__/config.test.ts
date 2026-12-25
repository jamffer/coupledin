import { describe, expect, it } from "vitest";

import {
  isPluggyEnabled,
  PLUGGY_WEBHOOK_PATH,
  resolveIncludeSandbox,
  webhookSecretsFromEnv,
} from "@/lib/pluggy/config";

describe("isPluggyEnabled", () => {
  it("só liga com PLUGGY_ENABLED exatamente igual a true", () => {
    expect(isPluggyEnabled({ PLUGGY_ENABLED: "true" })).toBe(true);
    expect(isPluggyEnabled({})).toBe(false);
    expect(isPluggyEnabled({ PLUGGY_ENABLED: "1" })).toBe(false);
    expect(isPluggyEnabled({ PLUGGY_ENABLED: "TRUE" })).toBe(false);
    expect(isPluggyEnabled({ PLUGGY_ENABLED: "false" })).toBe(false);
  });
});

describe("resolveIncludeSandbox", () => {
  it("fica desligado em produção na Vercel", () => {
    expect(resolveIncludeSandbox({ VERCEL_ENV: "production", NODE_ENV: "production" })).toBe(false);
  });

  it("fica ligado em preview e no computador", () => {
    expect(resolveIncludeSandbox({ VERCEL_ENV: "preview", NODE_ENV: "production" })).toBe(true);
    expect(resolveIncludeSandbox({ NODE_ENV: "development" })).toBe(true);
  });

  it("fica desligado num servidor de produção fora da Vercel", () => {
    expect(resolveIncludeSandbox({ NODE_ENV: "production" })).toBe(false);
  });

  it("PLUGGY_INCLUDE_SANDBOX manda, para testar o banco de teste em produção", () => {
    expect(
      resolveIncludeSandbox({ VERCEL_ENV: "production", PLUGGY_INCLUDE_SANDBOX: "true" }),
    ).toBe(true);
    expect(resolveIncludeSandbox({ VERCEL_ENV: "preview", PLUGGY_INCLUDE_SANDBOX: "false" })).toBe(
      false,
    );
  });
});

describe("webhookSecretsFromEnv", () => {
  it("junta a chave de assinatura atual e a anterior, sem vazios", () => {
    expect(
      webhookSecretsFromEnv({
        PLUGGY_WEBHOOK_SIGNING_SECRET: "whsec_new",
        PLUGGY_WEBHOOK_SIGNING_SECRET_OLD: " ",
        PLUGGY_WEBHOOK_HEADER_SECRET: "",
      }),
    ).toEqual({ signingSecrets: ["whsec_new"], headerSecret: undefined });
  });

  it("aceita o segredo de cabeçalho", () => {
    expect(webhookSecretsFromEnv({ PLUGGY_WEBHOOK_HEADER_SECRET: "abc" })).toEqual({
      signingSecrets: [],
      headerSecret: "abc",
    });
  });
});

describe("PLUGGY_WEBHOOK_PATH", () => {
  it("é o caminho cadastrado no painel da Pluggy", () => {
    expect(PLUGGY_WEBHOOK_PATH).toBe("/api/pluggy/webhook");
  });
});
