import { describe, expect, it } from "vitest";

import { refreshMessage } from "@/lib/pluggy/messages";

describe("refreshMessage (aviso do botão Atualizar)", () => {
  it("tudo lido: diz que atualizou", () => {
    expect(refreshMessage({ updated: 2, skipped: false, notUpdated: [] })).toEqual({
      ok: true,
      text: "Dados do banco atualizados.",
    });
  });

  it("leitura recente: diz que já está atualizado", () => {
    expect(refreshMessage({ updated: 0, skipped: true }).text).toBe("Os dados já estão atualizados.");
  });

  it("um banco de fora: não diz atualizado e nomeia o banco e o que fazer", () => {
    const msg = refreshMessage({
      updated: 1,
      skipped: false,
      notUpdated: [{ bank: "Banco X", reason: "login" }],
    });
    expect(msg.ok).toBe(false);
    expect(msg.text).toMatch(/^Atualizado só em parte\./);
    expect(msg.text).toContain("Banco X precisa de um novo login");
  });

  it("nenhum lido: só os motivos", () => {
    const msg = refreshMessage({
      updated: 0,
      skipped: false,
      notUpdated: [
        { bank: "A", reason: "atualizando" },
        { bank: "B", reason: "falha" },
      ],
    });
    expect(msg).toEqual({
      ok: false,
      text: "A ainda está buscando os dados. Tente de novo em alguns minutos. B não respondeu agora. Tente de novo em instantes.",
    });
  });
});

describe("refreshMessage: lançamentos", () => {
  it("saldos lidos mas lançamentos não: avisa que a fila Revisar não foi atualizada", () => {
    const msg = refreshMessage({
      updated: 0,
      skipped: false,
      notUpdated: [{ bank: "Banco X", reason: "lancamentos" }],
    });
    expect(msg.ok).toBe(false);
    expect(msg.text).toBe(
      "Banco X: saldos atualizados, mas os lançamentos não vieram. Tente de novo em instantes.",
    );
  });
});
