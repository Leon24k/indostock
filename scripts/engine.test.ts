// Uji sanity engine backtest — jalankan: npm run test:engine
import {
  sma,
  ema,
  rsi,
  idxAtOrBefore,
  FundamentalSeries,
  runSingleStock,
  runRotation,
  computeMetrics,
  type Candle,
  type QuarterInput,
} from "../src/engine/index";

let passed = 0;
let failed = 0;
function eq(a: number, b: number, eps = 1e-9, label = ""): void {
  const ok = Math.abs(a - b) <= eps;
  if (ok) passed++;
  else {
    failed++;
    console.error(`  FAIL ${label}: got ${a}, want ${b}`);
  }
}
function ok(cond: boolean, label: string): void {
  if (cond) passed++;
  else {
    failed++;
    console.error(`  FAIL ${label}`);
  }
}

// ---------- indikator ----------
{
  const s = sma([1, 2, 3, 4, 5], 3);
  ok(isNaN(s[0]) && isNaN(s[1]), "sma NaN prefix");
  eq(s[2], 2, 1e-12, "sma[2]");
  eq(s[4], 4, 1e-12, "sma[4]");

  const e = ema([2, 2, 2, 2], 2);
  eq(e[1], 2, 1e-12, "ema konstan");

  const r = rsi([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16], 14);
  eq(r[14], 100, 1e-9, "rsi monoton naik = 100");
  const r2 = rsi([16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1], 14);
  eq(r2[14], 0, 1e-9, "rsi monoton turun = 0");

  eq(idxAtOrBefore(["a", "c", "e"], "d"), 1, 0, "idxAtOrBefore");
  eq(idxAtOrBefore(["a", "c", "e"], "a"), 0, 0, "idxAtOrBefore exact");
  eq(idxAtOrBefore(["a", "c", "e"], "z"), 2, 0, "idxAtOrBefore last");
}

// ---------- fundamental point-in-time ----------
{
  const q = (end: string, eps: number, ni: number, rev: number): QuarterInput => ({
    endDate: end,
    period: "quarterly",
    revenue: rev,
    netIncome: ni,
    netIncomeCommon: ni,
    epsBasic: eps,
    equity: 10_000,
    totalAssets: 20_000,
    totalDebt: 2_000,
    shares: 100,
  });
  const quarters = [
    q("2022-09-30", 10, 1000, 5000),
    q("2022-12-31", 10, 1000, 5000),
    q("2023-03-31", 10, 1000, 5000),
    q("2023-06-30", 10, 1000, 5000),
    q("2023-09-30", 10, 1000, 5000),
    q("2023-12-31", 10, 1000, 5000),
    q("2024-03-31", 10, 1000, 5000),
    q("2024-06-30", 10, 1000, 5000),
  ];
  const divs = [
    { exDate: "2024-01-15", amount: 10 },
    { exDate: "2024-04-15", amount: 10 },
    { exDate: "2024-07-15", amount: 10 },
    { exDate: "2024-10-15", amount: 10 },
  ];
  const fs = new FundamentalSeries(quarters, divs);
  const m = fs.metricsAt("2024-12-01", 400);
  eq(m.epsTtm ?? 0, 40, 1e-9, "epsTtm");
  eq(m.per ?? 0, 10, 1e-9, "per");
  eq(m.pbv ?? 0, 4, 1e-9, "pbv");
  eq(m.roe ?? 0, 0.4, 1e-9, "roe");
  eq(m.der ?? 0, 0.2, 1e-9, "der");
  eq(m.divYield ?? 0, 0.1, 1e-9, "divYield");
  eq(m.payout ?? 0, 1.0, 1e-9, "payout");
  eq(m.revGrowth ?? 1, 0, 1e-9, "revGrowth");

  // lookahead: laporan Q3-2024 (end 2024-09-30) belum tersedia di 2024-10-01 (lag 60 hari)
  const fs2 = new FundamentalSeries(
    [...quarters, q("2024-09-30", 50, 5000, 5000)],
    divs,
  );
  const early = fs2.metricsAt("2024-10-01", 400);
  eq(early.epsTtm ?? 0, 40, 1e-9, "anti-lookahead: Q3-2024 belum masuk");
  const late = fs2.metricsAt("2024-12-01", 400);
  eq(late.epsTtm ?? 0, 80, 1e-9, "setelah lag, Q3-2024 masuk (10+10+10+50)");
}

// ---------- backtest saham tunggal ----------
{
  const mk = (n: number, f: (i: number) => number): Candle[] => {
    const out: Candle[] = [];
    const d0 = new Date("2024-01-01T00:00:00Z");
    for (let i = 0; i < n; i++) {
      const dt = new Date(d0);
      dt.setUTCDate(dt.getUTCDate() + i);
      const px = f(i);
      out.push({
        date: dt.toISOString().slice(0, 10),
        open: px, high: px, low: px, close: px, adjClose: px, volume: 1000,
      });
    }
    return out;
  };
  const up = mk(60, (i) => 100 + i);
  const bench = mk(60, () => 10);

  // buy & hold tanpa biaya: equity akhir = initial * P_last/P_first
  const r = runSingleStock(up, bench, {
    mode: "single",
    symbol: "TEST",
    strategy: { kind: "buy_hold" },
    initialCapital: 1_000_000,
    costs: { commissionPct: 0, slippagePct: 0 },
  });
  const expect = 1_000_000 * (159 / 100);
  eq(r.equity[r.equity.length - 1].value, expect, 1e-6, "buy&hold final equity");

  // buy & hold dengan biaya: dikurangi biaya masuk sekali
  const r2 = runSingleStock(up, bench, {
    mode: "single",
    symbol: "TEST",
    strategy: { kind: "buy_hold" },
    initialCapital: 1_000_000,
    costs: { commissionPct: 0.5, slippagePct: 0 },
  });
  const expect2 = (1_000_000 - 1_000_000 * 0.005) * (159 / 100);
  eq(r2.equity[r2.equity.length - 1].value, expect2, 1e-6, "buy&hold dengan komisi");

  // MA cross menghasilkan buy pertama lalu sell saat trend turun
  const shape = [...mk(40, (i) => 100 + i), ...mk(40, (i) => 139 - i)];
  const r3 = runSingleStock(shape, [...bench, ...mk(40, () => 10)], {
    mode: "single",
    symbol: "TEST",
    strategy: { kind: "ma_cross", maType: "sma", fast: 3, slow: 10 },
    initialCapital: 1_000_000,
    costs: { commissionPct: 0.15, slippagePct: 0.1 },
  });
  ok(r3.trades.length >= 2, "ma_cross menghasilkan >=2 transaksi");
  ok(r3.trades[0].side === "buy", "transaksi pertama buy");
  ok(r3.trades.some((t) => t.side === "sell"), "ada sell setelah trend turun");
  ok(r3.metrics.maxDrawdown <= 0, "maxDrawdown <= 0");
}

// ---------- metrik ----------
{
  const equity = [
    { date: "2024-01-01", value: 100 },
    { date: "2024-01-02", value: 110 },
    { date: "2024-01-03", value: 99 },
  ];
  const m = computeMetrics(equity, [], [], [1, 1, 1]);
  eq(m.totalReturn, -0.01, 1e-9, "totalReturn");
  eq(m.maxDrawdown, 99 / 110 - 1, 1e-9, "maxDrawdown 10%");
}

// ---------- rotasi portofolio ----------
{
  const mkCandles = (startIso: string, n: number, price: number): Candle[] => {
    const out: Candle[] = [];
    const d0 = new Date(startIso + "T00:00:00Z");
    let d = new Date(d0);
    while (out.length < n) {
      const iso = d.toISOString().slice(0, 10);
      const dow = d.getUTCDay();
      if (dow !== 0 && dow !== 6) {
        out.push({
          date: iso, open: price, high: price, low: price,
          close: price, adjClose: price, volume: 1_000_000,
        });
      }
      d = new Date(d);
      d.setUTCDate(d.getUTCDate() + 1);
    }
    return out;
  };
  const q = (end: string, eps: number): QuarterInput => ({
    endDate: end, period: "quarterly",
    revenue: 5000, netIncome: eps * 100, netIncomeCommon: eps * 100, epsBasic: eps,
    equity: 10_000, totalAssets: 20_000, totalDebt: 2_000, shares: 100,
  });
  const quarters = [
    q("2023-03-31", 10), q("2023-06-30", 10), q("2023-09-30", 10), q("2023-12-31", 10),
    q("2024-03-31", 10), q("2024-06-30", 10), q("2024-09-30", 10), q("2024-12-31", 10),
  ];
  const bench = mkCandles("2025-01-01", 80, 10);
  const r = runRotation(
    [
      { symbol: "AAA", candles: mkCandles("2025-01-01", 80, 100), fundamentals: quarters, dividends: [] },
      { symbol: "BBB", candles: mkCandles("2025-01-01", 80, 50), fundamentals: quarters.map((x) => ({ ...x, epsBasic: 20, netIncome: 2000, netIncomeCommon: 2000 })), dividends: [] },
    ],
    bench,
    {
      mode: "rotation",
      filters: {},
      rankBy: "per_asc",
      topN: 1,
      rebalance: "monthly",
      initialCapital: 100_000_000,
      costs: { commissionPct: 0.15, slippagePct: 0.1 },
      lotSize: 100,
      start: "2025-01-01",
      end: "2025-04-30",
    },
  );
  // PER: AAA = 100/40 = 2.5 ; BBB = 50/80 = 0.625 → BBB harus terpilih
  ok(r.trades.length > 0, "rotasi menghasilkan transaksi");
  ok(r.trades.every((t) => t.symbol === "BBB"), "hanya BBB (PER terendah) yang dibeli");
  ok(r.holdingsAtEnd.some((h) => h.symbol === "BBB"), "holding akhir = BBB");
  ok(r.equity.length > 30, "kurva ekuitas terisi");
  ok(r.holdingsAtEnd[0].qty % 100 === 0, "jumlah lembar kelipatan lot");
  // harga konstan → tanpa capital gain; equity = modal - biaya
  const spent = r.trades.reduce((a, t) => a + t.value, 0);
  ok(spent < 100_000_000, "total beli < modal");
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
