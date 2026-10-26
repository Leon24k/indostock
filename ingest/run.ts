// Orchestrator ingestion data IDX → Supabase.
// Pemakaian: tsx ingest/run.ts <quotes|history|financials|dividends|indexes|fundamentals>
//            [--symbols=A,B] [--full]
import { loadEnv } from "./lib/env";
import { idx, sleep } from "./lib/idx";
import { db, logFinish, logStart, restGet, upsert } from "./lib/db";

loadEnv();

const num = (v: unknown): number | null =>
  typeof v === "number" && isFinite(v) ? v : null;

// ---------------- quotes (snapshot harian seluruh emiten) ----------------

type ScreenRow = Record<string, unknown> & { symbol?: string; ticker?: string };

async function ingestQuotes() {
  const logId = await logStart("quotes");
  let rows = 0;
  try {
    const env = idx<{ rows: ScreenRow[] }>([
      "stocks", "screen", "-f", "mcap>0", "-n", "0",
    ], 600);
    const list = env.data.rows ?? [];
    if (list.length === 0) throw new Error("screen mengembalikan 0 baris");

    const stocks: Record<string, unknown>[] = [];
    const quotes: Record<string, unknown>[] = [];
    for (const r of list) {
      const symbol = String(r.symbol ?? r.ticker ?? "");
      if (!symbol) continue;
      stocks.push({
        symbol,
        name: String(r.name ?? symbol),
        market_cap: num(r.market_cap),
        updated_at: new Date().toISOString(),
      });
      quotes.push({
        symbol,
        price: num(r.price),
        change: num(r.change),
        change_pct: num(r.change_pct),
        previous_close: num(r.previous_close),
        open: num(r.open),
        day_high: num(r.day_high),
        day_low: num(r.day_low),
        volume: num(r.volume),
        avg_volume_3m: num(r.avg_volume_3m),
        market_cap: num(r.market_cap),
        pe_trailing: num(r.pe_trailing),
        pe_forward: num(r.pe_forward),
        eps_ttm: num(r.eps_ttm),
        price_to_book: num(r.price_to_book),
        dividend_yield_pct: num(r.dividend_yield_pct),
        week52_high: num(r.week52_high),
        week52_low: num(r.week52_low),
        sma50: num(r.sma50),
        sma200: num(r.sma200),
        updated_at: new Date().toISOString(),
      });
    }
    rows += await upsert("stocks", stocks, "symbol");
    rows += await upsert("quotes_latest", quotes, "symbol");
    console.log(`quotes(screen): ${list.length} emiten diperbarui`);

    // Fase 2: quote batch, melengkapi volume/OHLC/SMA/market_state
    // (kolom yang tidak dikirim akan mempertahankan nilai lama di upsert PostgREST).
    const allSyms = (await restGet<{ symbol: string}[]>("/stocks?select=symbol&order=market_cap.desc.nullslast")).map((s) => s.symbol);
    const quoteCols: Record<string, unknown>[] = [];
    for (let i = 0; i < allSyms.length; i += 75) {
      const batch = allSyms.slice(i, i + 75).filter((s) => !s.startsWith("^"));
      if (batch.length === 0) continue;
      try {
        const env = idx<Record<string, any>[]>(["stocks", "quote", batch.join(",")], 180);
        for (const q of env.data ?? []) {
          if (!q?.symbol) continue;
          quoteCols.push({
            symbol: String(q.symbol),
            price: num(q.price),
            change: num(q.change),
            change_pct: num(q.change_pct),
            previous_close: num(q.previous_close),
            open: num(q.open),
            day_high: num(q.day_high),
            day_low: num(q.day_low),
            volume: num(q.volume),
            avg_volume_3m: num(q.avg_volume_3m),
            market_cap: num(q.market_cap),
            pe_trailing: num(q.pe_trailing),
            pe_forward: num(q.pe_forward),
            eps_ttm: num(q.eps_ttm),
            price_to_book: num(q.price_to_book),
            dividend_yield_pct: num(q.dividend_yield_pct),
            week52_high: num(q.week52_high),
            week52_low: num(q.week52_low),
            sma50: num(q.sma50),
            sma200: num(q.sma200),
            market_state: q.market_state ?? null,
            market_time: q.market_time ?? null,
            updated_at: new Date().toISOString(),
          });
        }
      } catch (e) {
        console.warn(`quote batch ${i}: ${(e as Error).message.slice(0, 120)}`);
      }
      await sleep(250);
    }
    rows += await upsert("quotes_latest", quoteCols, "symbol");
    console.log(`quotes(batch): ${quoteCols.length} emiten dilengkapi`);
    await logFinish(logId, true, rows);
  } catch (e) {
    await logFinish(logId, false, rows, String(e));
    throw e;
  }
}

// ---------------- fundamentals (snapshot per emiten, mingguan) ----------------

async function ingestFundamentals(symbols?: string[]) {
  const logId = await logStart("fundamentals");
  let rows = 0;
  let fail = 0;
  try {
    const syms = symbols ?? (await restGet<{ symbol: string }[]>("/stocks?select=symbol&order=market_cap.desc.nullslast")).map((s) => s.symbol);
    console.log(`fundamentals: ${syms.length} simbol`);
    const today = new Date().toISOString().slice(0, 10);
    for (let i = 0; i < syms.length; i++) {
      const sym = syms[i];
      try {
        const env = idx<Record<string, any>>(["stocks", "fundamental", sym]);
        const d = env.data ?? {};
        const v = d.valuation ?? {}, p = d.profitability ?? {}, h = d.health ?? {},
          g = d.growth ?? {}, dv = d.dividend ?? {}, ps = d.per_share ?? {}, an = d.analyst ?? {};
        await upsert(
          "fundamentals",
          [{
            symbol: sym,
            as_of: today,
            market_cap: num(v.market_cap),
            beta: num(d.beta),
            pe_trailing: num(v.pe_trailing),
            pe_forward: num(v.pe_forward),
            peg: num(v.peg),
            price_to_book: num(v.price_to_book),
            price_to_sales: num(v.price_to_sales),
            ev_to_ebitda: num(v.ev_to_ebitda),
            ev_to_revenue: num(v.ev_to_revenue),
            roe_pct: num(p.roe_pct),
            roa_pct: num(p.roa_pct),
            gross_margin_pct: num(p.gross_margin_pct),
            operating_margin_pct: num(p.operating_margin_pct),
            net_margin_pct: num(p.net_margin_pct),
            debt_to_equity: num(h.debt_to_equity),
            current_ratio: num(h.current_ratio),
            quick_ratio: num(h.quick_ratio),
            total_debt: num(h.total_debt),
            total_cash: num(h.total_cash),
            revenue_growth_pct: num(g.revenue_growth_pct),
            earnings_growth_pct: num(g.earnings_growth_pct),
            revenue_cagr_5y_pct: num(g.revenue_cagr_5y_pct),
            eps_growth_3y_pct: num(g.eps_growth_3y_pct),
            dividend_yield_pct: num(dv.yield_pct),
            payout_ratio_pct: num(dv.payout_ratio_pct),
            ex_dividend_date: typeof dv.ex_dividend_date === "string" ? dv.ex_dividend_date : null,
            eps_ttm: num(ps.eps_ttm),
            eps_forward: num(ps.eps_forward),
            book_value: num(ps.book_value),
            recommendation: an.recommendation ?? null,
            target_mean: num(an.target_mean),
            target_high: num(an.target_high),
            target_low: num(an.target_low),
            analysts: num(an.analysts) != null ? Math.round(num(an.analysts)!) : null,
            fiscal_year_end: typeof d.fiscal_year_end === "string" ? d.fiscal_year_end : null,
            most_recent_quarter: typeof d.most_recent_quarter === "string" ? d.most_recent_quarter : null,
          }],
          "symbol,as_of",
        );
        await upsert(
          "stocks",
          [{
            symbol: sym,
            name: String(d.name ?? sym),
            sector: d.sector ?? null,
            industry: d.industry ?? null,
            market_cap: num(v.market_cap),
            updated_at: new Date().toISOString(),
          }],
          "symbol",
        );
        rows++;
      } catch (e) {
        fail++;
        if (fail <= 5) console.warn(`  ${sym}: ${(e as Error).message.slice(0, 120)}`);
      }
      if (i % 25 === 0) {
        console.log(`  progress ${i}/${syms.length}`);
        await sleep(50);
      }
      await sleep(120);
    }
    console.log(`fundamentals selesai: ${rows} ok, ${fail} gagal`);
    await logFinish(logId, rows > 0, rows, `${fail} gagal`);
  } catch (e) {
    await logFinish(logId, false, rows, String(e));
    throw e;
  }
}

// ---------------- history (OHLCV harian, inkremental) ----------------

async function ingestHistory(symbols?: string[]) {
  const logId = await logStart("history");
  let rows = 0;
  let fail = 0;
  try {
    const syms = symbols ?? (await restGet<{ symbol: string }[]>("/stocks?select=symbol&order=market_cap.desc.nullslast")).map((s) => s.symbol);
    const lastDates = new Map<string, string>();
    try {
      const agg = await restGet<{ symbol: string; last: string | null }[]>(
        "/daily_prices?select=symbol,last:max(date)&group_by=symbol",
      );
      for (const a of agg) if (a.last) lastDates.set(a.symbol, a.last);
    } catch {
      console.warn("gagal ambil last date, akan pakai periode penuh");
    }
    const today = new Date();
    console.log(`history: ${syms.length} simbol`);
    for (let i = 0; i < syms.length; i++) {
      const sym = syms[i];
      const last = lastDates.get(sym);
      let period = "10y";
      if (last) {
        const diff = (today.getTime() - Date.parse(last + "T00:00:00Z")) / 86400000;
        if (diff <= 4) continue; // sudah segar
        period = diff <= 10 ? "5d" : diff <= 45 ? "3mo" : diff <= 200 ? "1y" : "10y";
      }
      try {
        const env = idx<{ candles: { time: string; open: number; high: number; low: number; close: number; adj_close: number; volume: number }[] }>(
          ["stocks", "history", sym, "--period", period, "--interval", "1d"],
        );
        const candles = env.data.candles ?? [];
        const priceRows = candles
          .map((c) => ({
            symbol: sym,
            date: c.time.slice(0, 10),
            open: num(c.open),
            high: num(c.high),
            low: num(c.low),
            close: c.close,
            adj_close: num(c.adj_close) ?? c.close,
            volume: c.volume,
          }))
          .filter((r) => r.close != null);
        rows += await upsert("daily_prices", priceRows, "symbol,date");
      } catch (e) {
        fail++;
        if (fail <= 5) console.warn(`  ${sym}: ${(e as Error).message.slice(0, 120)}`);
      }
      if (i % 25 === 0) {
        console.log(`  progress ${i}/${syms.length} (baris: ${rows})`);
        await sleep(50);
      }
      await sleep(150);
    }
    console.log(`history selesai: ${rows} baris, ${fail} gagal`);
    await logFinish(logId, true, rows, `${fail} gagal`);
  } catch (e) {
    await logFinish(logId, false, rows, String(e));
    throw e;
  }
}

// ---------------- financials (laporan keuangan) ----------------

async function ingestFinancials(symbols?: string[]) {
  const logId = await logStart("financials");
  let rows = 0;
  let fail = 0;
  try {
    const syms = symbols ?? (await restGet<{ symbol: string }[]>("/stocks?select=symbol&order=market_cap.desc.nullslast")).map((s) => s.symbol);
    console.log(`financials: ${syms.length} simbol`);
    for (let i = 0; i < syms.length; i++) {
      const sym = syms[i];
      const outRows: Record<string, unknown>[] = [];
      try {
        for (const period of ["annual", "quarterly"] as const) {
          const env = idx<{
            periods: {
              end_date: string;
              income?: Record<string, number | null>;
              balance?: Record<string, number | null>;
              cash_flow?: Record<string, number | null>;
            }[];
          }>(["stocks", "financials", sym, "--period", period]);
          for (const p of env.data.periods ?? []) {
            const inc = p.income ?? {}, bal = p.balance ?? {}, cf = p.cash_flow ?? {};
            outRows.push({
              symbol: sym,
              end_date: p.end_date,
              period,
              revenue: num(inc.total_revenue),
              gross_profit: num(inc.gross_profit),
              operating_income: num(inc.operating_income),
              ebitda: num(inc.ebitda),
              ebit: num(inc.ebit),
              interest_income: num(inc.interest_income),
              interest_expense: num(inc.interest_expense),
              net_interest_income: num(inc.net_interest_income),
              pretax_income: num(inc.pretax_income),
              tax_provision: num(inc.tax_provision),
              net_income: num(inc.net_income),
              net_income_common: num(inc.net_income_common),
              eps_basic: num(inc.eps_basic),
              eps_diluted: num(inc.eps_diluted),
              total_assets: num(bal.total_assets),
              total_liabilities: num(bal.total_liabilities),
              stockholders_equity: num(bal.stockholders_equity),
              cash_and_equivalents: num(bal.cash_and_equivalents),
              total_debt: num(bal.total_debt),
              net_debt: num(bal.net_debt),
              shares_outstanding: num(bal.shares_outstanding),
              cf_operating: num(cf.operating),
              cf_investing: num(cf.investing),
              cf_financing: num(cf.financing),
              capex: num(cf.capital_expenditure),
              free_cash_flow: num(cf.free_cash_flow),
              dividends_paid: num(cf.dividends_paid),
            });
          }
        }
        rows += await upsert("financials", outRows, "symbol,end_date,period");
      } catch (e) {
        fail++;
        if (fail <= 5) console.warn(`  ${sym}: ${(e as Error).message.slice(0, 120)}`);
      }
      if (i % 25 === 0) {
        console.log(`  progress ${i}/${syms.length}`);
        await sleep(50);
      }
      await sleep(120);
    }
    console.log(`financials selesai: ${rows} baris, ${fail} gagal`);
    await logFinish(logId, rows > 0, rows, `${fail} gagal`);
  } catch (e) {
    await logFinish(logId, false, rows, String(e));
    throw e;
  }
}

// ---------------- dividends ----------------

async function ingestDividends(symbols?: string[]) {
  const logId = await logStart("dividends");
  let rows = 0;
  let fail = 0;
  try {
    const syms = symbols ?? (await restGet<{ symbol: string }[]>("/stocks?select=symbol&order=market_cap.desc.nullslast")).map((s) => s.symbol);
    console.log(`dividends: ${syms.length} simbol`);
    for (let i = 0; i < syms.length; i++) {
      const sym = syms[i];
      try {
        const env = idx<{ dividends: { date: string; amount: number }[] }>(["stocks", "dividends", sym]);
        const dRows = (env.data.dividends ?? []).map((d) => ({
          symbol: sym,
          ex_date: d.date,
          amount: d.amount,
        }));
        rows += await upsert("dividends", dRows, "symbol,ex_date,amount");
      } catch (e) {
        fail++;
        if (fail <= 5) console.warn(`  ${sym}: ${(e as Error).message.slice(0, 120)}`);
      }
      if (i % 25 === 0) {
        console.log(`  progress ${i}/${syms.length}`);
        await sleep(50);
      }
      await sleep(120);
    }
    console.log(`dividends selesai: ${rows} baris, ${fail} gagal`);
    await logFinish(logId, rows > 0, rows, `${fail} gagal`);
  } catch (e) {
    await logFinish(logId, false, rows, String(e));
    throw e;
  }
}

// ---------------- indexes (benchmark IHSG & LQ45) ----------------

async function ingestIndexes() {
  const logId = await logStart("indexes");
  let rows = 0;
  try {
    const targets = [
      { symbol: "^JKSE", name: "IDX Composite" },
      { symbol: "^JKLQ45", name: "IDX LQ45" },
    ];
    for (const t of targets) {
      await upsert("stocks", [{ symbol: t.symbol, name: t.name, sector: "INDEX", updated_at: new Date().toISOString() }], "symbol");
      const env = idx<{ candles: { time: string; open: number; high: number; low: number; close: number; adj_close: number; volume: number }[] }>(
        ["stocks", "history", t.symbol, "--period", "max", "--interval", "1d"],
      );
      const priceRows = (env.data.candles ?? []).map((c) => ({
        symbol: t.symbol,
        date: c.time.slice(0, 10),
        open: num(c.open),
        high: num(c.high),
        low: num(c.low),
        close: c.close,
        adj_close: num(c.adj_close) ?? c.close,
        volume: c.volume,
      }));
      rows += await upsert("daily_prices", priceRows, "symbol,date");
      // Snapshot quote indeks untuk fallback live (dashboard) saat Yahoo menolak.
      const last = priceRows[priceRows.length - 1];
      const prev = priceRows[priceRows.length - 2];
      if (last && prev) {
        rows += await upsert(
          "quotes_latest",
          [{
            symbol: t.symbol,
            price: last.close,
            change: last.close - prev.close,
            change_pct: prev.close ? (last.close / prev.close - 1) * 100 : null,
            previous_close: prev.close,
            open: last.open ?? null,
            day_high: last.high ?? null,
            day_low: last.low ?? null,
            volume: last.volume ?? null,
            market_state: "CLOSED",
            updated_at: new Date().toISOString(),
          }],
          "symbol",
        );
      }
      console.log(`indexes: ${t.symbol} ${priceRows.length} baris`);
    }
    await logFinish(logId, true, rows);
  } catch (e) {
    await logFinish(logId, false, rows, String(e));
    throw e;
  }
}

// ---------------- main ----------------

async function main() {
  const arg = process.argv[2] ?? "quotes";
  const symbolsArg = process.argv.find((a) => a.startsWith("--symbols="));
  const symbols = symbolsArg ? symbolsArg.slice(10).split(",").map((s) => s.trim().toUpperCase()).filter(Boolean) : undefined;

  switch (arg) {
    case "quotes": return ingestQuotes();
    case "fundamentals": return ingestFundamentals(symbols);
    case "history": return ingestHistory(symbols);
    case "financials": return ingestFinancials(symbols);
    case "dividends": return ingestDividends(symbols);
    case "indexes": return ingestIndexes();
    default:
      console.error(`Perintah tidak dikenal: ${arg}`);
      console.error("Pakai: quotes | fundamentals | history | financials | dividends | indexes [--symbols=A,B]");
      process.exit(1);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
