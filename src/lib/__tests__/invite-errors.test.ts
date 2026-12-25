import { describe, expect, it } from "vitest";

import { inviteErrorMessage } from "@/lib/invite-errors";

describe("inviteErrorMessage", () => {
  it("convite inexistente", () => {
    expect(inviteErrorMessage({ message: "INVITE_CODE_NOT_FOUND" })).toBe(
      "Código de convite não encontrado ou já utilizado.",
    );
  });

  it("espaço cheio", () => {
    expect(inviteErrorMessage({ message: "COUPLE_SPACE_FULL" })).toBe(
      "Este espaço já está completo (limite de 2 pessoas).",
    );
  });

  it("quem já tem espaço recebe uma explicação em português", () => {
    expect(inviteErrorMessage({ message: "ALREADY_IN_COUPLE" })).toBe(
      "Você já está em um espaço de casal. Para entrar no espaço do seu par, fale com o suporte.",
    );
  });

  it("erro do gatilho antigo, em inglês, também vira português", () => {
    expect(
      inviteErrorMessage({ message: "couple_id cannot be changed directly after being set. Use an authorized procedure." }),
    ).toBe("Você já está em um espaço de casal. Para entrar no espaço do seu par, fale com o suporte.");
  });

  it("qualquer outro erro não mostra o texto cru", () => {
    expect(inviteErrorMessage({ message: "connection reset" })).toBe("Ocorreu um erro ao entrar no espaço.");
    expect(inviteErrorMessage(null)).toBe("Ocorreu um erro ao entrar no espaço.");
  });
});
