import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  brapiAvailableUrl,
  brapiQuoteUrl,
  brapiTreasuryUrl,
  normalizeTicker,
  parseBrapiAvailable,
  parseBrapiQuote,
  parseTreasuryQuote,
} from "./brapi";

// O token da Brapi fica só no servidor (variável BRAPI_TOKEN, sem o prefixo VITE_).
// Sem token, a Brapi ainda responde alguns tickers de graça.
function brapiToken(): string | undefined {
  return process.env.BRAPI_TOKEN || undefined;
}

const TickerInput = z.object({ ticker: z.string().min(1).max(30) });

async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Brapi respondeu ${res.status}`);
  return res.json();
}

/** Cotação de ação ou FII. Devolve null quando não acha ou a Brapi falha. */
export const getBrapiQuote = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => TickerInput.parse(input))
  .handler(async ({ data }): Promise<number | null> => {
    const ticker = normalizeTicker(data.ticker);
    if (!ticker) return null;
    try {
      return parseBrapiQuote(await getJson(brapiQuoteUrl(ticker, brapiToken())));
    } catch (err) {
      console.error(`Brapi: falha na cotação de ${ticker}:`, err instanceof Error ? err.message : err);
      return null;
    }
  });

/** Valor de um título do Tesouro Direto. */
export const getTreasuryQuote = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => TickerInput.parse(input))
  .handler(async ({ data }): Promise<number | null> => {
    const symbol = normalizeTicker(data.ticker);
    if (!symbol) return null;
    try {
      return parseTreasuryQuote(await getJson(brapiTreasuryUrl(symbol, brapiToken())));
    } catch (err) {
      console.error(`Brapi: falha no Tesouro ${symbol}:`, err instanceof Error ? err.message : err);
      return null;
    }
  });

/** Lista de tickers da B3 disponíveis na Brapi, para a busca de ativos. */
export const getBrapiAvailable = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async (): Promise<string[]> => {
    try {
      return parseBrapiAvailable(await getJson(brapiAvailableUrl(brapiToken())));
    } catch (err) {
      console.error("Brapi: falha na lista de ativos:", err instanceof Error ? err.message : err);
      return [];
    }
  });
