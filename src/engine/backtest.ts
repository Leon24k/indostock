import { FundamentalSeries, type DividendInput, type QuarterInput } from "./fundamental";
import { ema, idxAtOrBefore, macd, roc, rollingExtremes, rsi, sma } from "./indicators";
import {
  computeMetrics,
  drawdownSeries,
  type Metrics,
  type Point,
  type TradeRecord,
} from "./metrics";

// ============================================================
// Backtest engine — murni TypeScript, berjalan di browser.
//
// Konvensi realisme:
// - Mode saham tunggal: sinyal dihitung dari data s.d. bar t,
//   dieksekusi pada penutupan bar t+1 (anti lookahead sesama bar).
// - Mode rotasi: rebalancing pada penutupan hari perdana periode
//   (minggu/bulan/kuartal) memakai data s.d. bar tersebut.
// - Return dihitung dari adj_close (total return: split + dividen).
// - Rasio fundamental (PER dsb.) dihitung dari harga RAW + laporan
//   keuangan yang sudah tersedia (end_date + lag publikasi 60 hari).
// - Biaya: komisi + slippage per sisi transaksi, lot 100 lembar.
// ============================================================

export type Candle = {
  date: string; // YYYY-MM-DD
  open: number;
  high: number;
  low: number;
  close: number; // harga raw
  adjClose: number; // split+dividen adjusted
  volume: number;
};

export type CostConfig = {
  commissionPct: number; // mis. 0.15
  slippagePct: number; // mis. 0.1
};

export type SingleStrategy =
  | { kind: "buy_hold" }
  | { kind: "ma_cross"; maType: "sma" | "ema"; fast: number; slow: number }
  | { kind: "rsi_rev"; period: number; buyBelow: number; sellAbove: number }
  | { kind: "macd" }
  | { kind: "breakout"; lookback: number };

export type SingleBacktestConfig = {
  mode: "single";
  symbol: string;
  strategy: SingleStrategy;
  start?: string;
  end?: string;
  initialCapital: number;
  costs: CostConfig;
};

export type RotationUniverseFilters = {
  maxPer?: number;
  minPer?: number;
  maxPbv?: number;
  minPbv?: number;
  minRoePct?: number;
  maxDer?: number;
  minDivYieldPct?: number;
  minRevGrowthPct?: number;
  minMomentumPct?: number; // ROC 12 bulan, persen
  aboveSma200?: boolean;
  minPrice?: number;
};

export type RankBy =
  | "per_asc"
  | "pbv_asc"
  | "roe_desc"
  | "div_yield_desc"
  | "momentum_desc"
  | "rev_growth_desc"
  | "earnings_yield_desc"
  | "per_roe";

export type RotationBacktestConfig = {
  mode: "rotation";
  filters: RotationUniverseFilters;
  rankBy: RankBy;
  topN: number;
  rebalance: "weekly" | "monthly" | "quarterly";
  start?: string;
  end?: string;
  initialCapital: number;
  costs: CostConfig;
  lotSize: number;
};

export type BacktestConfig = SingleBacktestConfig | RotationBacktestConfig;

export type BacktestResult = {
  config: BacktestConfig;
  equity: Point[];
  benchmark: Point[];
  drawdown: Point[];
  metrics: Metrics;
  trades: TradeRecord[];
  holdingsAtEnd: { symbol: string; qty: number; lastPrice: number; value: number; weightPct: number }[];
  warnings: string[];
  universeSize: number;
};

export type RotationInput = {
  symbol: string;
  candles: Candle[];
  fundamentals: QuarterInput[];
  dividends: DividendInput[];
};

// ---------- util ----------

function windowSlice<T extends { date: string }>(rows: T[], start?: string, end?: string): T[] {
  return rows.filter(
    (r) => (!start || r.date >= start) && (!end || r.date <= end),
  );
}

function isoWeekKey(d: string): string {
  const dt = new Date(d + "T00:00:00Z");
  const day = dt.getUTCDay() || 7;
  dt.setUTCDate(dt.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(dt.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((dt.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${dt.getUTCFullYear()}-W${week}`;
}

function periodKey(d: string, mode: "weekly" | "monthly" | "quarterly"): string {
  if (mode === "weekly") return isoWeekKey(d);
  if (mode === "monthly") return d.slice(0, 7);
  const y = d.slice(0, 4);
  const q = Math.floor((Number(d.slice(5, 7)) - 1) / 3);
  return `${y}-Q${q}`;
}

function normalizeBenchmark(candles: Candle[], initialCapital: number): Point[] {
  if (candles.length === 0) return [];
  const scale = initialCapital / candles[0].adjClose;
  return candles.map((c) => ({ date: c.date, value: c.adjClose * scale }));
}

// ---------- sinyal saham tunggal ----------

export function generateSignals(candles: Candle[], strategy: SingleStrategy): number[] {
  const closes = candles.map((c) => c.adjClose);
  const n = closes.length;
  const sig = new Array<number>(n).fill(0);

  switch (strategy.kind) {
    case "buy_hold":
      return closes.map(() => 1);
    case "ma_cross": {
      const { fast, slow, maType } = strategy;
      if (fast >= slow) return sig;
      const f = maType === "sma" ? sma(closes, fast) : ema(closes, fast);
      const s = maType === "sma" ? sma(closes, slow) : ema(closes, slow);
      let pos = 0;
      for (let i = 0; i < n; i++) {
        if (!isNaN(f[i]) && !isNaN(s[i])) pos = f[i] > s[i] ? 1 : 0;
        sig[i] = pos;
      }
      return sig;
    }
    case "rsi_rev": {
      const r = rsi(closes, strategy.period);
      let pos = 0;
      for (let i = 0; i < n; i++) {
        if (!isNaN(r[i])) {
          if (r[i] < strategy.buyBelow) pos = 1;
          else if (r[i] > strategy.sellAbove) pos = 0;
        }
        sig[i] = pos;
      }
      return sig;
    }
    case "macd": {
      const { line, signal } = macd(closes);
      let pos = 0;
      for (let i = 0; i < n; i++) {
        if (!isNaN(line[i]) && !isNaN(signal[i])) pos = line[i] > signal[i] ? 1 : 0;
        sig[i] = pos;
      }
      return sig;
    }
    case "breakout": {
      const { max, min } = rollingExtremes(closes, strategy.lookback);
      let pos = 0;
      for (let i = 0; i < n; i++) {
        if (!isNaN(max[i])) {
          if (closes[i] >= max[i]) pos = 1; // penutupan = tertinggi N hari
          else if (!isNaN(min[i]) && closes[i] <= min[i]) pos = 0; // jatuh ke terendah N hari
        }
        sig[i] = pos;
      }
      return sig;
    }
  }
}

export function runSingleStock(
  allCandles: Candle[],
  benchmarkCandles: Candle[],
  cfg: SingleBacktestConfig,
): BacktestResult {
  const warnings: string[] = [];
  const candles = windowSlice(allCandles, cfg.start, cfg.end);
  if (candles.length < 30) {
    return emptyResult(cfg, ["Data tidak cukup (min. 30 bar). Jalankan ingestion dulu."]);
  }
  const bench = windowSlice(benchmarkCandles, candles[0].date, candles[candles.length - 1].date);

  const sig = generateSignals(candles, cfg.strategy);
  const costPct = cfg.costs.commissionPct + cfg.costs.slippagePct;

  const equity: Point[] = [{ date: candles[0].date, value: cfg.initialCapital }];
  const invested: number[] = [0];
  const trades: TradeRecord[] = [];
  let eq = cfg.initialCapital;
  let pos = 0;
  let entryIdx = -1;

  for (let t = 1; t < candles.length; t++) {
    const want = sig[t - 1] ?? 0; // eksekusi tertunda satu bar
    if (want !== pos) {
      const price = candles[t].adjClose;
      const turnover = Math.abs(want - pos);
      const fee = eq * turnover * (costPct / 100);
      eq -= fee;
      if (want === 1) {
        trades.push({
          date: candles[t].date,
          symbol: cfg.symbol,
          side: "buy",
          qty: eq / price,
          price,
          fee,
          value: eq,
          reason: "Sinyal entry",
        });
        entryIdx = t;
      } else {
        trades.push({
          date: candles[t].date,
          symbol: cfg.symbol,
          side: "sell",
          qty: eq / price,
          price,
          fee,
          value: eq,
          reason: "Sinyal exit",
        });
        if (entryIdx >= 0) {
          // trade round-trip terekam lewat pasangan buy/sell di metrics
        }
      }
      pos = want;
    }
    const r = candles[t].adjClose / candles[t - 1].adjClose - 1;
    eq = eq * (1 + pos * r);
    equity.push({ date: candles[t].date, value: eq });
    invested.push(pos);
  }

  const benchmark = normalizeBenchmark(bench, cfg.initialCapital);
  const metrics = computeMetrics(equity, benchmark, trades, invested);
  return {
    config: cfg,
    equity,
    benchmark,
    drawdown: drawdownSeries(equity),
    metrics,
    trades,
    holdingsAtEnd: pos === 1
      ? [{
          symbol: cfg.symbol,
          qty: eq / candles[candles.length - 1].adjClose,
          lastPrice: candles[candles.length - 1].adjClose,
          value: eq,
          weightPct: 100,
        }]
      : [],
    warnings,
    universeSize: 1,
  };
}

// ---------- mode rotasi portofolio ----------

type SymData = {
  symbol: string;
  dates: string[];
  adjClose: number[];
  rawClose: number[];
  sma200: number[];
  mom12: number[];
  fund: FundamentalSeries;
};

export function runRotation(
  inputs: RotationInput[],
  benchmarkCandles: Candle[],
  cfg: RotationBacktestConfig,
): BacktestResult {
  const warnings: string[] = [];
  const benchAll = windowSlice(benchmarkCandles, cfg.start, cfg.end);
  if (benchAll.length < 30) {
    return emptyResult(cfg, [
      "Data benchmark (^JKSE) tidak tersedia. Jalankan `npm run ingest:indexes`.",
    ]);
  }
  const calendar = benchAll.map((c) => c.date);
  const startD = calendar[0];
  const endD = calendar[calendar.length - 1];

  const data: SymData[] = [];
  let skipped = 0;
  for (const inp of inputs) {
    const candles = windowSlice(inp.candles, startD, endD);
    if (candles.length < 30) {
      skipped++;
      continue;
    }
    const closes = candles.map((c) => c.adjClose);
    const fund = new FundamentalSeries(inp.fundamentals, inp.dividends);
    data.push({
      symbol: inp.symbol,
      dates: candles.map((c) => c.date),
      adjClose: closes,
      rawClose: candles.map((c) => c.close),
      sma200: sma(closes, 200),
      mom12: roc(closes, 252),
      fund,
    });
  }
  if (skipped > 0) {
    warnings.push(
      `${skipped} simbol dilewati karena data harga < 30 bar pada periode ini (belum listing / data belum di-injest).`,
    );
  }
  if (data.length === 0) {
    return emptyResult(cfg, ["Tidak ada simbol dengan data cukup."]);
  }

  const lot = Math.max(1, cfg.lotSize);
  const buyCostPct = (cfg.costs.commissionPct + cfg.costs.slippagePct) / 100;
  const sellCostPct = (cfg.costs.commissionPct + cfg.costs.slippagePct) / 100;

  let cash = cfg.initialCapital;
  const holdings = new Map<string, number>(); // symbol -> qty lembar

  const equity: Point[] = [];
  const investedFraction: number[] = [];
  const trades: TradeRecord[] = [];

  const priceAt = (s: SymData, d: string): { adj: number; raw: number; i: number } | null => {
    const i = idxAtOrBefore(s.dates, d);
    if (i < 0) return null;
    return { adj: s.adjClose[i], raw: s.rawClose[i], i };
  };

  const valueAt = (d: string): number => {
    let v = 0;
    for (const [sym, qty] of holdings) {
      const s = data.find((x) => x.symbol === sym)!;
      const p = priceAt(s, d);
      if (p) v += qty * p.adj;
    }
    return v;
  };

  let prevKey: string | null = null;

  for (const d of calendar) {
    const key = periodKey(d, cfg.rebalance);
    const isRebalance = prevKey !== null && key !== prevKey;
    prevKey = key;

    if (isRebalance) {
      const investedNow = valueAt(d);
      const totalEquity = cash + investedNow;

      // --- kandidat lolos filter dinamis ---
      type Cand = {
        s: SymData;
        price: number;
        score: number;
        currentValue: number;
      };
      const cands: Cand[] = [];
      for (const s of data) {
        const p = priceAt(s, d);
        if (!p || !(p.adj > 0)) continue;
        const f = cfg.filters;
        if (f.minPrice != null && p.raw < f.minPrice) continue;
        const m = s.fund.metricsAt(d, p.raw);

        if (f.minPer != null || f.maxPer != null) {
          if (m.per == null) continue;
          if (f.minPer != null && m.per < f.minPer) continue;
          if (f.maxPer != null && m.per > f.maxPer) continue;
        }
        if (f.minPbv != null || f.maxPbv != null) {
          if (m.pbv == null) continue;
          if (f.minPbv != null && m.pbv < f.minPbv) continue;
          if (f.maxPbv != null && m.pbv > f.maxPbv) continue;
        }
        if (f.minRoePct != null) {
          if (m.roe == null || m.roe * 100 < f.minRoePct) continue;
        }
        if (f.maxDer != null) {
          if (m.der == null || m.der > f.maxDer) continue;
        }
        if (f.minDivYieldPct != null) {
          if (m.divYield == null || m.divYield * 100 < f.minDivYieldPct) continue;
        }
        if (f.minRevGrowthPct != null) {
          if (m.revGrowth == null || m.revGrowth * 100 < f.minRevGrowthPct) continue;
        }
        if (f.minMomentumPct != null) {
          const mom = s.mom12[p.i];
          if (isNaN(mom) || mom * 100 < f.minMomentumPct) continue;
        }
        if (f.aboveSma200) {
          const sm = s.sma200[p.i];
          if (isNaN(sm) || s.adjClose[p.i] <= sm) continue;
        }

        let score: number | null = null;
        switch (cfg.rankBy) {
          case "per_asc": score = m.per; break;
          case "pbv_asc": score = m.pbv; break;
          case "roe_desc": score = m.roe == null ? null : -m.roe; break;
          case "div_yield_desc": score = m.divYield == null ? null : -m.divYield; break;
          case "momentum_desc": {
            const mom = s.mom12[p.i];
            score = isNaN(mom) ? null : -mom;
            break;
          }
          case "rev_growth_desc": score = m.revGrowth == null ? null : -m.revGrowth; break;
          case "earnings_yield_desc": score = m.earningsYield == null ? null : -m.earningsYield; break;
          case "per_roe":
            if (m.per == null || m.roe == null || m.roe <= 0) score = null;
            else score = m.per / m.roe;
            break;
        }
        if (score == null || !isFinite(score)) continue;

        cands.push({
          s,
          price: p.adj,
          score,
          currentValue: (holdings.get(s.symbol) ?? 0) * p.adj,
        });
      }

      cands.sort((a, b) => a.score - b.score);
      const targets = cands.slice(0, Math.max(1, cfg.topN));
      const targetSet = new Set(targets.map((c) => c.s.symbol));
      const investable = totalEquity * 0.99;
      const targetValue = investable / targets.length;

      // --- jual: keluar dari target & kelebihan bobot ---
      for (const [sym, qty] of [...holdings]) {
        const s = data.find((x) => x.symbol === sym)!;
        const p = priceAt(s, d);
        if (!p) continue;
        if (!targetSet.has(sym)) {
          const px = p.adj * (1 - sellCostPct);
          const value = qty * p.adj;
          const fee = value * (cfg.costs.commissionPct / 100);
          cash += value - fee;
          holdings.delete(sym);
          trades.push({
            date: d, symbol: sym, side: "sell", qty, price: px, fee, value,
            reason: "Keluar dari seleksi",
          });
        } else {
          const overValue = qty * p.adj - targetValue;
          if (overValue > targetValue * 0.25) {
            const sellQty = Math.floor(overValue / p.adj / lot) * lot;
            if (sellQty >= lot && sellQty <= qty) {
              const value = sellQty * p.adj;
              const fee = value * (cfg.costs.commissionPct / 100);
              cash += value - fee;
              holdings.set(sym, qty - sellQty);
              trades.push({
                date: d, symbol: sym, side: "sell", qty: sellQty, price: p.adj, fee, value,
                reason: "Pangkas bobot",
              });
            }
          }
        }
      }

      // --- beli: menuju bobot target, urut peringkat terbaik dulu ---
      for (const c of targets) {
        const heldQty = holdings.get(c.s.symbol) ?? 0;
        const need = targetValue - heldQty * c.price;
        if (need <= 0) continue;
        let qty = Math.floor(need / (c.price * (1 + buyCostPct)) / lot) * lot;
        while (qty >= lot) {
          const value = qty * c.price;
          const fee = value * (cfg.costs.commissionPct / 100);
          const slip = value * (cfg.costs.slippagePct / 100);
          if (value + fee + slip <= cash) {
            cash -= value + fee + slip;
            holdings.set(c.s.symbol, heldQty + qty);
            trades.push({
              date: d, symbol: c.s.symbol, side: "buy", qty, price: c.price, fee, value,
              reason: "Masuk seleksi",
            });
            break;
          }
          qty -= lot;
        }
      }
    }

    const investedNow = valueAt(d);
    const total = cash + investedNow;
    equity.push({ date: d, value: total });
    investedFraction.push(total > 0 ? investedNow / total : 0);
  }

  const benchmark = normalizeBenchmark(benchAll, cfg.initialCapital);
  const metrics = computeMetrics(equity, benchmark, trades, investedFraction);
  const lastD = calendar[calendar.length - 1];
  const holdingsAtEnd = [...holdings.entries()].map(([sym, qty]) => {
    const s = data.find((x) => x.symbol === sym)!;
    const p = priceAt(s, lastD);
    const price = p?.adj ?? 0;
    return { symbol: sym, qty, lastPrice: price, value: qty * price, weightPct: 0 };
  });
  const totalEnd = holdingsAtEnd.reduce((a, h) => a + h.value, 0) + cash;
  for (const h of holdingsAtEnd) h.weightPct = totalEnd > 0 ? (h.value / totalEnd) * 100 : 0;

  return {
    config: cfg,
    equity,
    benchmark,
    drawdown: drawdownSeries(equity),
    metrics,
    trades,
    holdingsAtEnd,
    warnings,
    universeSize: data.length,
  };
}

function emptyResult(config: BacktestConfig, warnings: string[]): BacktestResult {
  return {
    config,
    equity: [],
    benchmark: [],
    drawdown: [],
    metrics: computeMetrics([], [], [], []),
    trades: [],
    holdingsAtEnd: [],
    warnings,
    universeSize: 0,
  };
}
