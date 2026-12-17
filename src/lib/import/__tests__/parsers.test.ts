import { describe, it, expect } from "vitest";
import { parseBrazilianNumber, parseFlexibleDate, parseCsv, parseOfx, parseStatement } from "@/lib/import";

describe("parseBrazilianNumber", () => {
  it.each([
    ["1.234,56", 1234.56],
    ["-1.234,56", -1234.56],
    ["R$ 89,90", 89.9],
    ["1234.56", 1234.56],
    ["-45.3", -45.3],
    ["(12,00)", -12],
    ["1,234.56", 1234.56],
  ])("%s -> %s", (input, expected) => {
    expect(parseBrazilianNumber(input)).toBeCloseTo(expected);
  });

  it("returns NaN for garbage", () => {
    expect(parseBrazilianNumber("abc")).toBeNaN();
  });
});

describe("parseFlexibleDate", () => {
  it.each([
    ["2026-06-01", "2026-06-01"],
    ["01/06/2026", "2026-06-01"],
    ["1/6/26", "2026-06-01"],
    ["20260601", "2026-06-01"],
    ["20260601120000[-3:BRT]", "2026-06-01"],
  ])("%s -> %s", (input, expected) => {
    expect(parseFlexibleDate(input)).toBe(expected);
  });

  it("returns null for invalid dates", () => {
    expect(parseFlexibleDate("31/02/2026")).toBeNull();
    expect(parseFlexibleDate("hoje")).toBeNull();
  });
});

describe("parseOfx", () => {
  const ofx = `OFXHEADER:100
DATA:OFXSGML
<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKTRANLIST>
<STMTTRN>
<TRNTYPE>DEBIT
<DTPOSTED>20260603000000[-3:BRT]
<TRNAMT>-52.90
<FITID>abc-001
<MEMO>IFOOD *RESTAURANTE
</STMTTRN>
<STMTTRN>
<TRNTYPE>CREDIT</TRNTYPE>
<DTPOSTED>20260605</DTPOSTED>
<TRNAMT>5000,00</TRNAMT>
<FITID>abc-002</FITID>
<NAME>SALARIO EMPRESA</NAME>
</STMTTRN>
</BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`;

  it("reads SGML and XML-style transactions", () => {
    expect(parseOfx(ofx)).toEqual([
      { date: "2026-06-03", description: "IFOOD *RESTAURANTE", amount: -52.9, externalId: "abc-001" },
      { date: "2026-06-05", description: "SALARIO EMPRESA", amount: 5000, externalId: "abc-002" },
    ]);
  });
});

describe("parseCsv", () => {
  it("reads the Nubank card export (date,title,amount)", () => {
    const csv = "date,title,amount\n2026-06-02,Uber *Trip,23.45\n2026-06-04,Pagamento recebido,-1500.00\n";
    expect(parseCsv(csv)).toEqual([
      { date: "2026-06-02", description: "Uber *Trip", amount: 23.45 },
      { date: "2026-06-04", description: "Pagamento recebido", amount: -1500 },
    ]);
  });

  it("reads the Nubank account export with an id column", () => {
    const csv =
      "Data,Valor,Identificador,Descrição\n01/06/2026,-35.00,6650a1,Transferência enviada pelo Pix - JOAO\n";
    expect(parseCsv(csv)).toEqual([
      {
        date: "2026-06-01",
        description: "Transferência enviada pelo Pix - JOAO",
        amount: -35,
        externalId: "6650a1",
      },
    ]);
  });

  it("reads semicolon CSV with Brazilian numbers and quoted fields", () => {
    const csv = 'Data;Histórico;Valor\n02/06/2026;"Mercado; Bairro";"-1.234,56"\n';
    expect(parseCsv(csv)).toEqual([
      { date: "2026-06-02", description: "Mercado; Bairro", amount: -1234.56 },
    ]);
  });

  it("uses separate debit/credit columns when there is no single value column", () => {
    const csv = "Data;Descrição;Débito;Crédito\n02/06/2026;Padaria;12,50;\n03/06/2026;Pix recebido;;100,00\n";
    expect(parseCsv(csv)).toEqual([
      { date: "2026-06-02", description: "Padaria", amount: -12.5 },
      { date: "2026-06-03", description: "Pix recebido", amount: 100 },
    ]);
  });

  it("skips rows it cannot read (balances, blank lines)", () => {
    const csv = "Data;Descrição;Valor\n;SALDO ANTERIOR;100,00\n\n02/06/2026;Padaria;-5,00\n";
    expect(parseCsv(csv)).toHaveLength(1);
  });

  it("throws a clear error when columns are not recognized", () => {
    expect(() => parseCsv("foo,bar\n1,2\n")).toThrow(/colunas/i);
  });
});

describe("parseStatement", () => {
  it("flips the sign of card statements so purchases become outflows", () => {
    const rows = parseStatement("fatura.csv", "date,title,amount\n2026-06-02,Uber,23.45\n", "card");
    expect(rows[0].amount).toBe(-23.45);
  });

  it("creates stable ids for rows without one, distinguishing identical rows", () => {
    const csv = "date,title,amount\n2026-06-02,Cafe,5.00\n2026-06-02,Cafe,5.00\n";
    const a = parseStatement("f.csv", csv, "card");
    const b = parseStatement("f.csv", csv, "card");
    expect(a[0].externalId).toBe(b[0].externalId);
    expect(a[0].externalId).not.toBe(a[1].externalId);
  });

  it("detects OFX by content", () => {
    const ofx = "<OFX><STMTTRN><DTPOSTED>20260601<TRNAMT>-1.00<FITID>x<MEMO>A</STMTTRN></OFX>";
    expect(parseStatement("extrato.txt", ofx, "account")).toHaveLength(1);
  });
});
