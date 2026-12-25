import { describe, expect, it } from "vitest";

import { NOTHING_CHANGED, requireRows } from "@/lib/db-result";

describe("requireRows", () => {
  it("devolve as linhas quando o banco alterou algo", () => {
    expect(requireRows([{ id: "1" }])).toEqual([{ id: "1" }]);
  });

  it("0 linhas (RLS barrou ou o item sumiu) vira erro em português, nunca sucesso", () => {
    expect(() => requireRows([])).toThrow(NOTHING_CHANGED);
    expect(() => requireRows(null)).toThrow(NOTHING_CHANGED);
  });

  it("aceita uma mensagem própria", () => {
    expect(() => requireRows([], "Só quem lançou pode excluir.")).toThrow("Só quem lançou pode excluir.");
  });
});
