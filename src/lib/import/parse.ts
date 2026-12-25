/**
 * Leitura de extratos bancários (OFX e CSV) no navegador.
 * O arquivo nunca sai do dispositivo: só as linhas já interpretadas vão ao banco.
 */

export type ParsedRow = {
  /** YYYY-MM-DD */
  date: string;
  description: string;
  /** Negativo = saída de dinheiro, positivo = entrada (como no extrato da conta). */
  amount: number;
  /** Id fornecido pelo banco (FITID no OFX, "Identificador" no CSV do Nubank). */
  externalId?: string;
};

export function parseBrazilianNumber(raw: string): number {
  let s = (raw ?? "").trim();
  let negative = false;
  if (/^\(.*\)$/.test(s)) {
    negative = true;
    s = s.slice(1, -1);
  }
  s = s.replace(/R\$|\s/gi, "");
  if (s.endsWith("-")) {
    negative = !negative;
    s = s.slice(0, -1);
  }
  if (!/^[-+]?[\d.,]+$/.test(s)) return NaN;

  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  if (lastComma > -1 && lastDot > -1) {
    // O separador que aparece por último é o decimal.
    s = lastComma > lastDot ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  } else if (lastComma > -1) {
    s = s.replace(/\./g, "").replace(",", ".");
  } else if (/^[-+]?\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, ""); // "1.234" = mil duzentos e trinta e quatro
  }
  const n = Number(s);
  return negative ? -n : n;
}

function isoIfValid(y: number, m: number, d: number): string | null {
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function parseFlexibleDate(raw: string): string | null {
  const s = (raw ?? "").trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return isoIfValid(+m[1], +m[2], +m[3]);
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(s);
  if (m) {
    const year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    return isoIfValid(year, +m[2], +m[1]);
  }
  m = /^(\d{4})(\d{2})(\d{2})/.exec(s);
  if (m) return isoIfValid(+m[1], +m[2], +m[3]);
  return null;
}

// ---------------------------------------------------------------- OFX

function ofxTag(block: string, tag: string): string | undefined {
  const m = new RegExp(`<${tag}>([^<\\r\\n]*)`, "i").exec(block);
  return m ? m[1].trim() : undefined;
}

export function parseOfx(text: string): ParsedRow[] {
  const rows: ParsedRow[] = [];
  const blocks = text.match(/<STMTTRN>[\s\S]*?(?=<\/STMTTRN>|<STMTTRN>|<\/BANKTRANLIST>|$)/gi) ?? [];
  for (const block of blocks) {
    const date = parseFlexibleDate(ofxTag(block, "DTPOSTED") ?? "");
    const amount = parseBrazilianNumber(ofxTag(block, "TRNAMT") ?? "");
    const description = ofxTag(block, "MEMO") || ofxTag(block, "NAME") || "";
    if (!date || Number.isNaN(amount) || amount === 0) continue;
    const row: ParsedRow = { date, description, amount };
    const fitid = ofxTag(block, "FITID");
    if (fitid) row.externalId = fitid;
    rows.push(row);
  }
  return rows;
}

// ---------------------------------------------------------------- CSV

function splitCsvLine(line: string, delimiter: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delimiter) {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out.map((v) => v.trim());
}

function detectDelimiter(line: string): string {
  const counts = [";", ",", "\t"].map((d) => [d, splitCsvLine(line, d).length] as const);
  return counts.sort((a, b) => b[1] - a[1])[0][0];
}

type Role = "date" | "description" | "amount" | "debit" | "credit" | "id";

function normalizeHeader(h: string) {
  return h.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

function roleOf(header: string): Role | null {
  const h = normalizeHeader(header);
  if (/^(data|date|dt)\b/.test(h)) return "date";
  if (/^(identificador|id|fitid|codigo)$/.test(h)) return "id";
  if (/valor|amount|value|quantia|montante/.test(h)) return "amount";
  if (/debito|saida/.test(h)) return "debit";
  if (/credito|entrada/.test(h)) return "credit";
  if (/descri|title|titulo|historico|lancamento|estabelecimento|memo|detalhe/.test(h)) return "description";
  return null;
}

function mapColumns(cells: string[]): Partial<Record<Role, number>> {
  const map: Partial<Record<Role, number>> = {};
  cells.forEach((cell, i) => {
    const role = roleOf(cell);
    if (role && map[role] === undefined) map[role] = i;
  });
  return map;
}

export function parseCsv(text: string): ParsedRow[] {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  // Alguns bancos colocam linhas de cabeçalho antes da tabela: procura nas 15 primeiras.
  let headerIndex = -1;
  let delimiter = ",";
  let cols: Partial<Record<Role, number>> = {};
  for (let i = 0; i < Math.min(lines.length, 15); i++) {
    if (!lines[i].trim()) continue;
    const d = detectDelimiter(lines[i]);
    const map = mapColumns(splitCsvLine(lines[i], d));
    const hasValue = map.amount !== undefined || map.debit !== undefined || map.credit !== undefined;
    if (map.date !== undefined && map.description !== undefined && hasValue) {
      headerIndex = i;
      delimiter = d;
      cols = map;
      break;
    }
  }
  if (headerIndex === -1) {
    throw new Error(
      "Não reconheci as colunas do arquivo. Ele precisa ter colunas de data, descrição e valor.",
    );
  }

  const rows: ParsedRow[] = [];
  for (const line of lines.slice(headerIndex + 1)) {
    if (!line.trim()) continue;
    const cells = splitCsvLine(line, delimiter);
    const date = parseFlexibleDate(cells[cols.date!] ?? "");
    const description = cells[cols.description!] ?? "";
    let amount: number;
    if (cols.amount !== undefined) {
      amount = parseBrazilianNumber(cells[cols.amount] ?? "");
    } else {
      const debit = parseBrazilianNumber(cells[cols.debit ?? -1] ?? "");
      const credit = parseBrazilianNumber(cells[cols.credit ?? -1] ?? "");
      amount = !Number.isNaN(debit) && debit !== 0 ? -Math.abs(debit) : Math.abs(credit);
    }
    if (!date || !description || Number.isNaN(amount) || amount === 0) continue;
    const row: ParsedRow = { date, description, amount };
    const id = cols.id !== undefined ? cells[cols.id] : "";
    if (id) row.externalId = id;
    rows.push(row);
  }
  return rows;
}

// ---------------------------------------------------------------- entrada única

export type ImportTarget = "account" | "card";

/** FNV-1a: hash curto e estável, suficiente para deduplicar linhas sem id. */
function hash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

/**
 * Lê o arquivo, normaliza o sinal (fatura de cartão: compra vira saída) e garante
 * um id estável por linha, para que importar o mesmo arquivo duas vezes não duplique.
 */
export function parseStatement(fileName: string, text: string, target: ImportTarget): ParsedRow[] {
  const isOfx = /\.ofx$/i.test(fileName) || /<OFX>|<STMTTRN>/i.test(text);
  const rows = isOfx ? parseOfx(text) : parseCsv(text);
  const seen = new Map<string, number>();
  return rows.map((row) => {
    const amount = target === "card" ? -row.amount : row.amount;
    if (row.externalId) return { ...row, amount };
    const key = `${row.date}|${row.amount.toFixed(2)}|${row.description.trim().toLowerCase()}`;
    const n = seen.get(key) ?? 0;
    seen.set(key, n + 1);
    return { ...row, amount, externalId: `h${hash(`${key}|${n}`)}` };
  });
}
