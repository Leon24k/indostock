import { type Candle } from "@/engine/backtest";
import * as demo from "./demo";
import type {
  DividendRow,
  FinancialRow,
  IngestLogRow,
  PriceRow,
  ScreenerRow,
} from "./types";

const baseUrl = () => process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = () => process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/** True jika harus memakai dataset sintetis (Supabase belum dikonfigurasi). */
export const demoMode = () => !baseUrl() || !anonKey();

export function supabaseConfigured(): boolean {
  return Boolean(baseUrl() && anonKey());
}

async function rest<T>(path: string): Promise<T> {
  const res = await fetch(`${baseUrl()}/rest/v1${path}`, {
    headers: {
      apikey: anonKey()!,
      Authorization: `Bearer ${anonKey()!}`,
    },
  });
  if (!res.ok) {
    throw new Error(`Supabase ${res.status}: ${(await res.text()).slice(0, 300)}`);
  }
  return res.json();
}

export function toCandle(r: PriceRow): Candle {
  return {
    date: r.date,
    open: r.open ?? r.close,
    high: r.high ?? r.close,
    low: r.low ?? r.close,
    close: r.close,
    adjClose: r.adj_close ?? r.close,
    volume: r.volume ?? 0,
  };
}

export async function fetchScreener(): Promise<ScreenerRow[]> {
  if (demoMode()) return demo.demoScreenerRows();
  return rest<ScreenerRow[]>(
    "/screener_data?select=*&order=market_cap.desc.nullslast",
  );
}

export async function fetchStocksBasic(): Promise<{ symbol: string; name: string; sector: string | null; market_cap: number | null }[]> {
  return rest("/stocks?select=symbol,name,sector,market_cap&order=market_cap.desc.nullslast");
}

export async function fetchPrices(symbol: string, from?: string): Promise<Candle[]> {
  if (demoMode()) return demo.demoPrices(symbol, from);
  let q = `/daily_prices?symbol=eq.${encodeURIComponent(symbol)}&order=date.asc&select=date,open,high,low,close,adj_close,volume`;
  if (from) q += `&date=gte.${from}`;
  const rows = await rest<PriceRow[]>(q);
  return rows.map(toCandle);
}

export async function fetchPricesBatch(symbols: string[], from: string): Promise<Map<string, Candle[]>> {
  if (demoMode()) return demo.demoPricesBatch(symbols, from);
  const out = new Map<string, Candle[]>();
  const chunks = chunk(symbols, 80);
  await Promise.all(
    chunks.map(async (ch) => {
      const filter = ch.map((s) => `"${s}"`).join(",");
      const rows = await rest<(PriceRow & { symbol: string })[]>(
        `/daily_prices?symbol=in.(${encodeURIComponent(filter)})&date=gte.${from}&order=symbol.asc,date.asc&select=symbol,date,open,high,low,close,adj_close,volume`,
      );
      for (const r of rows) {
        const arr = out.get(r.symbol) ?? [];
        arr.push(toCandle(r));
        out.set(r.symbol, arr);
      }
    }),
  );
  for (const arr of out.values()) arr.sort((a, b) => (a.date < b.date ? -1 : 1));
  return out;
}

export async function fetchFinancials(symbols: string[]): Promise<Map<string, FinancialRow[]>> {
  if (demoMode()) return demo.demoFinancialsMap(symbols);
  const out = new Map<string, FinancialRow[]>();
  const chunks = chunk(symbols, 80);
  await Promise.all(
    chunks.map(async (ch) => {
      const filter = ch.map((s) => `"${s}"`).join(",");
      const rows = await rest<FinancialRow[]>(
        `/financials?symbol=in.(${encodeURIComponent(filter)})&order=symbol.asc,end_date.asc&select=*`,
      );
      for (const r of rows) {
        const arr = out.get(r.symbol) ?? [];
        arr.push(r);
        out.set(r.symbol, arr);
      }
    }),
  );
  return out;
}

export async function fetchDividends(symbols: string[]): Promise<Map<string, DividendRow[]>> {
  if (demoMode()) return demo.demoDividendsMap(symbols);
  const out = new Map<string, DividendRow[]>();
  const chunks = chunk(symbols, 80);
  await Promise.all(
    chunks.map(async (ch) => {
      const filter = ch.map((s) => `"${s}"`).join(",");
      const rows = await rest<DividendRow[]>(
        `/dividends?symbol=in.(${encodeURIComponent(filter)})&order=symbol.asc,ex_date.asc&select=symbol,ex_date,amount`,
      );
      for (const r of rows) {
        const arr = out.get(r.symbol) ?? [];
        arr.push(r);
        out.set(r.symbol, arr);
      }
    }),
  );
  return out;
}

export async function fetchIngestLog(limit = 12): Promise<IngestLogRow[]> {
  return rest<IngestLogRow[]>(
    `/ingest_log?order=id.desc&limit=${limit}&select=*`,
  );
}

export async function fetchOneStock(symbol: string): Promise<ScreenerRow | null> {
  if (demoMode()) return demo.demoOneStock(symbol);
  const rows = await rest<ScreenerRow[]>(
    `/screener_data?symbol=eq.${encodeURIComponent(symbol)}&select=*&limit=1`,
  );
  return rows[0] ?? null;
}

function chunk<T>(arr: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out;
}
