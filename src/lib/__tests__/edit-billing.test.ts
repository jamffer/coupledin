import { describe, expect, it } from "vitest";
import { billingDateForEdit } from "../edit-billing";

// Sofá de 3.000 em 10x, compra em 10/12/2026, cartão fecha dia 25.
// A 1ª parcela cai na fatura de 2026-12; a 3ª, em 2027-02.
const parcela3 = { date: "2026-12-10", billing_date: "2027-02-01", closingDay: 25 };

describe("billingDateForEdit (D2: editar parcela não muda o mês dela)", () => {
  it("mantém o mês da parcela quando só a categoria ou o texto mudam", () => {
    expect(billingDateForEdit(parcela3, { date: "2026-12-10", closingDay: 25 })).toBe("2027-02-01");
  });

  it("ao mudar a data da compra, desloca a parcela junto, sem perder a posição", () => {
    // Compra passa para 26/12 (depois do fechamento): 1ª parcela vai para 2027-01, a 3ª para 2027-03.
    expect(billingDateForEdit(parcela3, { date: "2026-12-26", closingDay: 25 })).toBe("2027-03-01");
  });

  it("ao trocar para um cartão com outro fechamento, recalcula a base e mantém a posição", () => {
    // Novo cartão fecha dia 5: compra de 10/12 vai para a fatura de 2027-01; a 3ª, para 2027-03.
    expect(billingDateForEdit(parcela3, { date: "2026-12-10", closingDay: 5 })).toBe("2027-03-01");
  });

  it("lançamento comum no débito continua no mês da data", () => {
    expect(
      billingDateForEdit(
        { date: "2026-12-10", billing_date: "2026-12-01", closingDay: null },
        { date: "2026-11-30", closingDay: null },
      ),
    ).toBe("2026-11-01");
  });

  it("compra de cartão sem parcela segue a regra do fechamento", () => {
    expect(
      billingDateForEdit(
        { date: "2026-12-10", billing_date: "2026-12-01", closingDay: 25 },
        { date: "2026-12-28", closingDay: 25 },
      ),
    ).toBe("2027-01-01");
  });

  it("lançamento antigo sem billing_date usa só a regra normal", () => {
    expect(
      billingDateForEdit(
        { date: "2026-12-10", billing_date: null, closingDay: 25 },
        { date: "2026-12-10", closingDay: 25 },
      ),
    ).toBe("2026-12-01");
  });

  it("de crédito para débito, a parcela fica no mesmo deslocamento a partir do mês da data", () => {
    expect(billingDateForEdit(parcela3, { date: "2026-12-10", closingDay: null })).toBe("2027-02-01");
  });
});
