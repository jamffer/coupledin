import { describe, expect, it, vi } from "vitest";

import {
  describePluggyFailure,
  missingDbVariable,
  pluggyFailure,
  PluggyError,
  supabaseFailure,
  toClientError,
} from "@/lib/pluggy/errors";
import { PLUGGY_MESSAGES, pluggyErrorMessage } from "@/lib/pluggy/messages";

const SECRET = "eyJhbGciOiJIUzI1NiJ9.segredo-que-nao-pode-vazar";

describe("missingDbVariable", () => {
  it("aponta a variável que falta, pelo nome", () => {
    expect(missingDbVariable({ SUPABASE_URL: "https://x.supabase.co" })).toBe(
      "SUPABASE_SERVICE_ROLE_KEY",
    );
    expect(missingDbVariable({ SUPABASE_SERVICE_ROLE_KEY: SECRET })).toBe("SUPABASE_URL");
    expect(missingDbVariable({ SUPABASE_URL: " ", SUPABASE_SERVICE_ROLE_KEY: SECRET })).toBe(
      "SUPABASE_URL",
    );
    expect(
      missingDbVariable({ SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: SECRET }),
    ).toBeUndefined();
  });
});

describe("supabaseFailure", () => {
  it("401 ou JWT inválido vira chave do banco inválida", () => {
    const e = supabaseFailure({ message: "Invalid API key", hint: SECRET }, 401);
    expect(e.code).toBe("db_key_invalid");
    expect(e.diagnosis).toEqual({ status: 401 });
    expect(supabaseFailure({ code: "PGRST301", message: "JWT expired" }, 0).code).toBe(
      "db_key_invalid",
    );
    expect(supabaseFailure({ code: "42501", message: "permission denied" }, 403).code).toBe(
      "db_key_invalid",
    );
  });

  it("outros erros do banco viram falha genérica do banco, com código e status", () => {
    const e = supabaseFailure({ code: "23503", message: `insert ... ${SECRET}` }, 409);
    expect(e.code).toBe("db_error");
    expect(e.diagnosis).toEqual({ status: 409, code: "23503" });
    expect(JSON.stringify(e.diagnosis)).not.toContain(SECRET);
  });

  it("descarta código com formato estranho (pode ser texto livre)", () => {
    const e = supabaseFailure({ code: "user joao@x.com", message: "x" }, 500);
    expect(e.diagnosis.code).toBeUndefined();
  });
});

describe("pluggyFailure", () => {
  it("401/403 da Pluggy vira credenciais recusadas", () => {
    const e = pluggyFailure({ code: 403, message: "Forbidden", codeDescription: "CLIENT_IP_NOT_ALLOWED" });
    expect(e.code).toBe("pluggy_auth");
    expect(e.diagnosis).toEqual({ status: 403, code: "CLIENT_IP_NOT_ALLOWED" });
  });

  it("erro de rede ou 5xx vira Pluggy indisponível, sem a mensagem original", () => {
    const net = Object.assign(new Error(`connect ${SECRET}`), { name: "RequestError", code: "ETIMEDOUT" });
    const e = pluggyFailure(net);
    expect(e.code).toBe("upstream");
    expect(e.diagnosis).toEqual({ code: "ETIMEDOUT", errorName: "RequestError" });
    expect(pluggyFailure({ code: 500, message: "boom" }).diagnosis).toEqual({ status: 500 });
  });

  it("mantém um PluggyError que já veio pronto", () => {
    const original = new PluggyError("not_configured", { variable: "PLUGGY_CLIENT_ID" });
    expect(pluggyFailure(original)).toBe(original);
  });
});

describe("describePluggyFailure", () => {
  it("monta a linha de log com etapa, motivo, status, código e variável", () => {
    const e = new PluggyError("db_key_invalid", { step: "perfil", status: 401, code: "PGRST301" });
    expect(describePluggyFailure(e)).toBe("etapa=perfil motivo=db_key_invalid status=401 codigo=PGRST301");
    const missing = new PluggyError("db_key_missing", {
      step: "perfil",
      variable: "SUPABASE_SERVICE_ROLE_KEY",
    });
    expect(describePluggyFailure(missing)).toBe(
      "etapa=perfil motivo=db_key_missing variavel=SUPABASE_SERVICE_ROLE_KEY",
    );
  });

  it("erro desconhecido registra só o tipo, nunca a mensagem", () => {
    expect(describePluggyFailure(new TypeError(SECRET))).toBe(
      "etapa=desconhecida motivo=unexpected erro=TypeError",
    );
  });
});

describe("toClientError", () => {
  it("registra a causa no log e devolve mensagem em português que a tela reconhece", () => {
    const log = { error: vi.fn(), warn: vi.fn() };
    const e = toClientError(
      new PluggyError("db_key_missing", { step: "perfil", variable: "SUPABASE_SERVICE_ROLE_KEY" }),
      log,
    );
    expect(log.error).toHaveBeenCalledWith(
      "[pluggy] falha ao conectar: etapa=perfil motivo=db_key_missing variavel=SUPABASE_SERVICE_ROLE_KEY",
    );
    expect(e.message).toBe(PLUGGY_MESSAGES.db_key_missing);
    expect(pluggyErrorMessage(e, "fallback")).toBe(PLUGGY_MESSAGES.db_key_missing);
  });

  it("erro inesperado chega à tela com a mensagem genérica (não cai no fallback)", () => {
    const log = { error: vi.fn(), warn: vi.fn() };
    const e = toClientError(new Error(SECRET), log);
    expect(e.message).toBe(PLUGGY_MESSAGES.unexpected);
    expect(pluggyErrorMessage(e, "fallback")).toBe(PLUGGY_MESSAGES.unexpected);
    expect(log.error.mock.calls.flat().join(" ")).not.toContain(SECRET);
  });

  it("situações do usuário (sem casal) vão como aviso, não como erro", () => {
    const log = { error: vi.fn(), warn: vi.fn() };
    toClientError(new PluggyError("no_couple", { step: "perfil" }), log);
    expect(log.warn).toHaveBeenCalledWith("[pluggy] falha ao conectar: etapa=perfil motivo=no_couple");
    expect(log.error).not.toHaveBeenCalled();
  });

  it("as mensagens novas falam da causa em termos gerais", () => {
    expect(PLUGGY_MESSAGES.db_key_missing).toMatch(/sem a chave do banco/);
    expect(PLUGGY_MESSAGES.db_key_invalid).toMatch(/chave do banco.*inválida/);
    expect(PLUGGY_MESSAGES.pluggy_auth).toMatch(/Pluggy recusou/);
  });
});
