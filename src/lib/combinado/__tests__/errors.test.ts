import { describe, expect, it } from "vitest";
import { COMBINADO_ERROR_CODES, translateCombinadoError } from "../errors";

const FALLBACK = "Não foi possível salvar agora. Tente novamente.";

describe("translateCombinadoError (revisão do QA, item 4)", () => {
  it("cobre os 13 códigos do banco", () => {
    expect(COMBINADO_ERROR_CODES).toEqual(
      expect.arrayContaining([
        "not authenticated",
        "couple needs two members",
        "invalid start month",
        "invalid model",
        "invalid amount",
        "invalid incomes",
        "plan needs income",
        "plan exceeds income",
        "plan leaves negative free",
        "plan not found",
        "cannot accept own proposal",
        "owner must belong to the couple",
        "personal needs owner",
      ]),
    );
  });

  it.each(COMBINADO_ERROR_CODES)("traduz %s sem deixar inglês", (code) => {
    const text = translateCombinadoError({ message: code, code: "P0001" });
    expect(text).not.toBe(FALLBACK);
    expect(text).not.toContain(code);
    expect(text).toMatch(/[.!]$/);
  });

  it("aceita Error comum e espaços em volta", () => {
    expect(translateCombinadoError(new Error(" plan not found "))).toBe(
      translateCombinadoError({ message: "plan not found" }),
    );
  });

  it("traduz restrição do banco e falta de permissão", () => {
    expect(
      translateCombinadoError({
        message: 'new row for relation "transactions" violates check constraint "x"',
        code: "23514",
      }),
    ).toBe("Algum valor não foi aceito. Confira e tente de novo.");
    expect(
      translateCombinadoError({ message: "permission denied for table couple_plans", code: "42501" }),
    ).toBe("Você não tem permissão para fazer isso.");
  });

  it.each([undefined, null, "", 42, {}, { message: "network error" }, new Error("boom")])(
    "usa a frase padrão para %p",
    (value) => {
      expect(translateCombinadoError(value)).toBe(FALLBACK);
    },
  );
});
