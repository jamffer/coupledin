import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  brapiAvailableUrl,
  brapiQuoteUrl,
  brapiTreasuryUrl,
  normalizeTicker,
  parseBrapiAvailable,
  parseBrapiQuote,
  parseTreasuryQuote,
} from "../brapi";

describe("normalizeTicker", () => {
  it("limpa espaços e deixa em maiúsculas", () => {
    expect(normalizeTicker(" petr4 ")).toBe("PETR4");
  });

  it("recusa ticker com caracteres que poderiam mudar a URL", () => {
    expect(normalizeTicker("PETR4?token=x")).toBeNull();
    expect(normalizeTicker("../quote")).toBeNull();
    expect(normalizeTicker("")).toBeNull();
    expect(normalizeTicker("A".repeat(31))).toBeNull();
  });

  it("aceita nomes do Tesouro com + e _", () => {
    expect(normalizeTicker("RENDA+2030")).toBe("RENDA+2030");
    expect(normalizeTicker("cdb_pre")).toBe("CDB_PRE");
  });
});

describe("URLs da Brapi", () => {
  it("põe o token só quando existe", () => {
    expect(brapiQuoteUrl("PETR4", "abc")).toBe("https://brapi.dev/api/quote/PETR4?token=abc");
    expect(brapiQuoteUrl("PETR4", undefined)).toBe("https://brapi.dev/api/quote/PETR4");
  });

  it("codifica o símbolo do Tesouro", () => {
    expect(brapiTreasuryUrl("RENDA+2030", "abc")).toBe(
      "https://brapi.dev/api/v2/treasury/indicators?symbols=RENDA%2B2030&token=abc",
    );
    expect(brapiTreasuryUrl("SELIC2029", "")).toBe(
      "https://brapi.dev/api/v2/treasury/indicators?symbols=SELIC2029",
    );
  });

  it("lista de ativos disponíveis", () => {
    expect(brapiAvailableUrl("abc")).toBe("https://brapi.dev/api/available?token=abc");
    expect(brapiAvailableUrl(undefined)).toBe("https://brapi.dev/api/available");
  });
});

describe("leitura das respostas", () => {
  it("cotação de ação", () => {
    expect(parseBrapiQuote({ results: [{ regularMarketPrice: 38.5 }] })).toBe(38.5);
    expect(parseBrapiQuote({ results: [] })).toBeNull();
    expect(parseBrapiQuote(null)).toBeNull();
    expect(parseBrapiQuote({ results: [{ regularMarketPrice: "38" }] })).toBeNull();
  });

  it("cotação do Tesouro", () => {
    expect(parseTreasuryQuote({ results: [{ value: 14000.12 }] })).toBe(14000.12);
    expect(parseTreasuryQuote({ error: true, message: "x" })).toBeNull();
  });

  it("lista de tickers", () => {
    expect(parseBrapiAvailable({ stocks: ["PETR4", "VALE3", 3] })).toEqual(["PETR4", "VALE3"]);
    expect(parseBrapiAvailable({})).toEqual([]);
  });
});

function listSourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === "__tests__" ? [] : listSourceFiles(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

describe("token da Brapi fora do navegador", () => {
  it("nenhum arquivo do app lê VITE_BRAPI_TOKEN nem chama a Brapi direto do navegador", () => {
    const root = join(__dirname, "..", "..");
    const offenders = listSourceFiles(root).filter((file) => {
      if (/\.server\.ts$|\.functions\.ts$|[\\/]lib[\\/]brapi\.ts$/.test(file)) return false;
      const text = readFileSync(file, "utf8");
      return text.includes("VITE_BRAPI_TOKEN") || text.includes("brapi.dev");
    });
    expect(offenders).toEqual([]);
  });
});
