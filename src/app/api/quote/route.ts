import { NextResponse, type NextRequest } from "next/server";
import * as demo from "@/lib/demo";
import type { LiveQuote } from "@/lib/types";

const YAHOO_CRUMB_FALLBACK =
  "https://query1.finance.yahoo.com/v7/finance/quote?symbols=";

export async function GET(request: NextRequest) {
  const symbols = request.nextUrl.searchParams.get("symbols")?.trim();
  if (!symbols) {
    return NextResponse.json({ error: "parameter symbols wajib" }, { status: 400 });
  }
  const list = symbols.split(",").map((s) => s.trim().toUpperCase()).slice(0, 30);

  // Mode demo: Supabase belum dikonfigurasi — data sintetis.
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return NextResponse.json({ quotes: demo.demoQuotes(list), source: "demo" });
  }

  try {
    const url = `${YAHOO_CRUMB_FALLBACK}${list.map((s) => encodeURIComponent(s)).join(",")}`;
    const res = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
        Accept: "application/json",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`yahoo ${res.status}`);
    const json = (await res.json()) as {
      quoteResponse?: {
        result?: {
          symbol?: string;
          regularMarketPrice?: number;
          regularMarketChangePercent?: number;
          regularMarketPreviousClose?: number;
          regularMarketDayHigh?: number;
          regularMarketDayLow?: number;
          regularMarketVolume?: number;
          marketState?: string;
        }[];
      };
    };
    const out: Record<string, LiveQuote> = {};
    for (const q of json.quoteResponse?.result ?? []) {
      if (!q.symbol) continue;
      out[q.symbol] = {
        symbol: q.symbol,
        price: q.regularMarketPrice ?? null,
        change_pct: q.regularMarketChangePercent ?? null,
        previous_close: q.regularMarketPreviousClose ?? null,
        day_high: q.regularMarketDayHigh ?? null,
        day_low: q.regularMarketDayLow ?? null,
        volume: q.regularMarketVolume ?? null,
        market_state: q.marketState ?? null,
      };
    }
    return NextResponse.json({ quotes: out, source: "yahoo" });
  } catch {
    // Fallback: data terakhir dari Supabase (ingest harian).
    const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (base && key) {
      const filter = list.map((s) => `"${s}"`).join(",");
      const r = await fetch(
        `${base}/rest/v1/quotes_latest?symbol=in.(${filter})&select=symbol,price,change_pct,previous_close,day_high,day_low,volume,market_state`,
        { headers: { apikey: key, Authorization: `Bearer ${key}` } },
      );
      if (r.ok) {
        const rows = (await r.json()) as LiveQuote[];
        const out: Record<string, LiveQuote> = {};
        for (const row of rows) out[row.symbol] = row;
        return NextResponse.json({ quotes: out, source: "supabase" });
      }
    }
    return NextResponse.json({ error: "sumber data tidak tersedia" }, { status: 502 });
  }
}
