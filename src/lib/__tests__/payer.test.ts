import { describe, expect, it } from "vitest";

import { payerOf } from "@/lib/payer";

const ana = { id: "a", display_name: "Ana", avatar_url: "ana.png" };
const beto = { id: "b", display_name: "Beto", avatar_url: "beto.png" };

describe("payerOf", () => {
  it("mostra quem pagou (responsible_id), não quem cadastrou", () => {
    const tx = {
      user_id: "a",
      responsible_id: "b",
      responsible: "Beto",
      profiles: { display_name: "Ana", avatar_url: "ana.png" },
    };
    expect(payerOf(tx, [ana, beto])).toEqual({ name: "Beto", avatarUrl: "beto.png" });
  });

  it("perfil ainda carregando: usa o nome gravado no lançamento, sem foto de outra pessoa", () => {
    const tx = {
      user_id: "a",
      responsible_id: "b",
      responsible: "Beto",
      profiles: { display_name: "Ana", avatar_url: "ana.png" },
    };
    expect(payerOf(tx, [])).toEqual({ name: "Beto", avatarUrl: undefined });
  });

  it("lançamento antigo sem responsible_id usa o nome gravado", () => {
    const tx = { user_id: "a", responsible_id: null, responsible: "Beto" };
    expect(payerOf(tx, [ana, beto])).toEqual({ name: "Beto", avatarUrl: undefined });
  });

  it("sem nenhum dado mostra Desconhecido", () => {
    expect(payerOf({ user_id: "a", responsible: "" }, [ana, beto])).toEqual({
      name: "Desconhecido",
      avatarUrl: undefined,
    });
  });

  it("ignora perfis nulos na lista de membros", () => {
    const tx = { user_id: "a", responsible_id: "a", responsible: "Ana" };
    expect(payerOf(tx, [null, undefined, ana])).toEqual({ name: "Ana", avatarUrl: "ana.png" });
  });
});
