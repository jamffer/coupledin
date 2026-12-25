import { describe, expect, it } from "vitest";
import {
  addLotToPortfolio,
  consolidateAsset,
  fixedIncomeValue,
  type InvestmentLot,
} from "../portfolio";

const NOW = new Date(2026, 11, 25, 12, 0, 0);

function lot(overrides: Partial<InvestmentLot>): InvestmentLot {
  return {
    id: "l1",
    couple_id: "c1",
    ticker: "CDB X",
    asset_type: "FIXED_INCOME",
    investment_behavior: "REINVESTS_AUTOMATICALLY",
    quantity: 1,
    average_price: 1000,
    purchase_date: "2026-11-25",
    custom_rate: 1,
    created_at: "2026-11-25T00:00:00Z",
    updated_at: "2026-11-25T00:00:00Z",
    ...overrides,
  } as InvestmentLot;
}

describe("fixedIncomeValue", () => {
  it("não rende nada no dia da compra", () => {
    expect(fixedIncomeValue(1000, "2026-12-25", 1, NOW)).toBeCloseTo(1000, 6);
  });

  it("um dia depois da virada do mês rende só um dia, não um mês inteiro", () => {
    const value = fixedIncomeValue(1000, "2026-11-30", 1, new Date(2026, 11, 1, 12));
    expect(value).toBeGreaterThan(1000);
    expect(value).toBeLessThan(1001);
  });

  it("rende proporcional aos dias corridos", () => {
    const halfYear = fixedIncomeValue(1000, "2026-06-25", 1, NOW);
    const days = 183;
    expect(halfYear).toBeCloseTo(1000 * Math.pow(1.01, days / (365.25 / 12)), 6);
  });

  it("compra no futuro ou data inválida devolve o principal", () => {
    expect(fixedIncomeValue(1000, "2027-01-10", 1, NOW)).toBe(1000);
    expect(fixedIncomeValue(1000, "lixo", 1, NOW)).toBe(1000);
  });
});

describe("consolidateAsset", () => {
  it("avalia cada lote de renda fixa com a própria taxa e data", () => {
    const old = lot({ id: "a", purchase_date: "2025-12-25", custom_rate: 1, average_price: 1000 });
    const recent = lot({ id: "b", purchase_date: "2026-12-25", custom_rate: 2, average_price: 1000 });

    const asset = consolidateAsset("CDB X", [recent, old], null, NOW);

    const expectedOld = fixedIncomeValue(1000, "2025-12-25", 1, NOW);
    expect(asset.total_invested).toBeCloseTo(2000, 6);
    expect(asset.current_value).toBeCloseTo(expectedOld + 1000, 6);
    expect(asset.current_price).toBeCloseTo((expectedOld + 1000) / 2, 6);
  });

  it("lote de renda fixa sem taxa usa a cotação do Tesouro, ou o preço pago", () => {
    const semTaxa = lot({ id: "a", custom_rate: 0, quantity: 2, average_price: 100 });
    expect(consolidateAsset("T", [semTaxa], 110, NOW).current_value).toBeCloseTo(220, 6);
    expect(consolidateAsset("T", [semTaxa], null, NOW).current_value).toBeCloseTo(200, 6);
  });

  it("ações usam a cotação de mercado sobre a quantidade total", () => {
    const a = lot({ id: "a", asset_type: "STOCK", ticker: "PETR4", quantity: 10, average_price: 30, custom_rate: 0 });
    const b = lot({ id: "b", asset_type: "STOCK", ticker: "PETR4", quantity: 10, average_price: 40, custom_rate: 0 });

    const asset = consolidateAsset("PETR4", [a, b], 50, NOW);

    expect(asset.total_quantity).toBe(20);
    expect(asset.average_price).toBeCloseTo(35, 6);
    expect(asset.current_value).toBeCloseTo(1000, 6);
    expect(asset.profit_loss_value).toBeCloseTo(300, 6);
    expect(asset.market_price).toBe(50);
  });
});

describe("addLotToPortfolio", () => {
  it("cria um ativo consolidado novo quando o ticker não existe", () => {
    const novo = lot({ id: "temp", asset_type: "STOCK", ticker: "VALE3", quantity: 2, average_price: 60, custom_rate: 0 });
    const result = addLotToPortfolio([], novo, NOW);

    expect(result).toHaveLength(1);
    expect(result[0].ticker).toBe("VALE3");
    expect(result[0].history).toEqual([novo]);
    expect(result[0].total_invested).toBeCloseTo(120, 6);
  });

  it("junta o lote ao ativo existente mantendo a cotação conhecida", () => {
    const antigo = lot({ id: "a", asset_type: "STOCK", ticker: "VALE3", quantity: 1, average_price: 50, custom_rate: 0 });
    const existing = consolidateAsset("VALE3", [antigo], 70, NOW);
    const novo = lot({ id: "temp", asset_type: "STOCK", ticker: "VALE3", quantity: 1, average_price: 60, custom_rate: 0 });

    const result = addLotToPortfolio([existing], novo, NOW);

    expect(result).toHaveLength(1);
    expect(result[0].history.map((h) => h.id)).toEqual(["temp", "a"]);
    expect(result[0].total_quantity).toBe(2);
    expect(result[0].current_value).toBeCloseTo(140, 6);
  });

  it("aceita cache vazio ou em formato inesperado", () => {
    const novo = lot({ id: "temp" });
    expect(addLotToPortfolio(undefined, novo, NOW)).toHaveLength(1);
  });
});
