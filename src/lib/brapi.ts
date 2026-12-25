// Funções puras para falar com a Brapi. O token (BRAPI_TOKEN) só existe no
// servidor: quem monta as URLs com token é src/lib/brapi.functions.ts.

const BRAPI_BASE = "https://brapi.dev/api";
const TICKER_PATTERN = /^[A-Z0-9.+_-]{1,30}$/;

/** Ticker em maiúsculas, ou null se tiver caracteres que mudariam a URL. */
export function normalizeTicker(raw: string): string | null {
  const ticker = String(raw ?? "").trim().toUpperCase();
  if (!TICKER_PATTERN.test(ticker) || ticker.includes("..")) return null;
  return ticker;
}

function withToken(url: string, token: string | undefined): string {
  if (!token) return url;
  return `${url}${url.includes("?") ? "&" : "?"}token=${encodeURIComponent(token)}`;
}

export function brapiQuoteUrl(ticker: string, token: string | undefined): string {
  return withToken(`${BRAPI_BASE}/quote/${encodeURIComponent(ticker)}`, token);
}

export function brapiTreasuryUrl(symbol: string, token: string | undefined): string {
  return withToken(
    `${BRAPI_BASE}/v2/treasury/indicators?symbols=${encodeURIComponent(symbol)}`,
    token,
  );
}

export function brapiAvailableUrl(token: string | undefined): string {
  return withToken(`${BRAPI_BASE}/available`, token);
}

function firstResult(json: unknown): Record<string, unknown> | null {
  if (!json || typeof json !== "object") return null;
  const results = (json as { results?: unknown }).results;
  if (!Array.isArray(results) || !results[0] || typeof results[0] !== "object") return null;
  return results[0] as Record<string, unknown>;
}

function positiveNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
}

export function parseBrapiQuote(json: unknown): number | null {
  return positiveNumber(firstResult(json)?.regularMarketPrice);
}

export function parseTreasuryQuote(json: unknown): number | null {
  if (json && typeof json === "object" && (json as { error?: unknown }).error) return null;
  return positiveNumber(firstResult(json)?.value);
}

export function parseBrapiAvailable(json: unknown): string[] {
  if (!json || typeof json !== "object") return [];
  const stocks = (json as { stocks?: unknown }).stocks;
  return Array.isArray(stocks) ? stocks.filter((s): s is string => typeof s === "string") : [];
}
