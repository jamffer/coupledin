import { describe, expect, it } from "vitest";
import { toPtBrErrorMessage } from "../error-messages";
import { NOTHING_CHANGED } from "../db-result";

const FALLBACK = "Tente de novo em instantes.";

describe("toPtBrErrorMessage", () => {
  it.each([
    ["Invalid login credentials", "E-mail ou senha incorretos."],
    ["User already registered", "Já existe uma conta com este e-mail."],
    ["Email not confirmed", "Confirme seu e-mail antes de entrar. O link está na sua caixa de entrada."],
    ["Password should be at least 6 characters", "A senha precisa ter pelo menos 6 caracteres."],
    ["Email rate limit exceeded", "Muitas tentativas seguidas. Espere alguns minutos e tente de novo."],
    ["For security purposes, you can only request this after 42 seconds.", "Muitas tentativas seguidas. Espere alguns minutos e tente de novo."],
    ["TypeError: Failed to fetch", "Sem conexão com o servidor. Verifique sua internet e tente de novo."],
    ["new row violates row-level security policy for table \"goals\"", "Você não tem permissão para fazer isso."],
    ["JWT expired", "Sua sessão expirou. Entre de novo."],
    ["duplicate key value violates unique constraint \"x\"", "Esse item já existe."],
    ["The object exceeded the maximum allowed size", "O arquivo é grande demais."],
    ["Unable to validate email address: invalid format", "E-mail inválido."],
  ])("traduz %s", (raw, expected) => {
    expect(toPtBrErrorMessage(new Error(raw), FALLBACK)).toBe(expected);
  });

  it("aceita objeto de erro do Supabase (sem ser Error) e texto puro", () => {
    expect(toPtBrErrorMessage({ message: "Invalid login credentials" }, FALLBACK)).toBe(
      "E-mail ou senha incorretos.",
    );
    expect(toPtBrErrorMessage("Failed to fetch", FALLBACK)).toBe(
      "Sem conexão com o servidor. Verifique sua internet e tente de novo.",
    );
  });

  it("mantém mensagens que o próprio app já escreveu em português", () => {
    expect(toPtBrErrorMessage(new Error(NOTHING_CHANGED), FALLBACK)).toBe(NOTHING_CHANGED);
    expect(toPtBrErrorMessage(new Error("Código de convite não encontrado ou já utilizado."), FALLBACK)).toBe(
      "Código de convite não encontrado ou já utilizado.",
    );
  });

  it("usa a mensagem padrão para qualquer texto cru em inglês ou vazio", () => {
    expect(toPtBrErrorMessage(new Error("invalid input syntax for type uuid: \"x\""), FALLBACK)).toBe(FALLBACK);
    expect(toPtBrErrorMessage(new Error("Something weird happened"), FALLBACK)).toBe(FALLBACK);
    expect(toPtBrErrorMessage(null, FALLBACK)).toBe(FALLBACK);
    expect(toPtBrErrorMessage(undefined, FALLBACK)).toBe(FALLBACK);
  });

  it("não deixa passar texto em inglês só porque tem acento num dado", () => {
    expect(toPtBrErrorMessage(new Error("invalid type Saída"), FALLBACK)).toBe(FALLBACK);
  });

  it("tempo esgotado vira aviso em português", () => {
    const abort = new Error("The operation was aborted.");
    abort.name = "AbortError";
    expect(toPtBrErrorMessage(abort, FALLBACK)).toBe(
      "A operação demorou demais. Verifique sua internet e tente de novo.",
    );
  });
});
