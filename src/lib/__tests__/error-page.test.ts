import { describe, expect, it } from "vitest";
import { renderErrorPage } from "../error-page";

describe("renderErrorPage", () => {
  it("mostra a página de erro em português", () => {
    const html = renderErrorPage();
    expect(html).toContain('<html lang="pt-BR">');
    expect(html).toContain("Esta página não carregou");
    expect(html).toContain("Tentar de novo");
    expect(html).toContain("Ir para o início");
  });

  it("não tem mais textos em inglês", () => {
    const html = renderErrorPage();
    for (const english of ["This page didn't load", "Something went wrong", "Try again", "Go home"]) {
      expect(html).not.toContain(english);
    }
  });
});
