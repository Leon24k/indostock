import { mean, stdev } from "./indicators";

export type Point = { date: string; value: number };
export type TradeRecord = {
  date: string;
  symbol: string;
  side: "buy" | "sell";
  qty: number;
  price: number;
  fee: number;
  value: number;
  reason: string;
};

export type Metrics = {
  totalReturn: number; // desimal
  cagr: number;
  volatility: number; // tahunan
  sharpe: number;
  sortino: number;
  maxDrawdown: number; // negatif, desimal
  maxDDDurationDays: number;
  calmar: number | null;
  exposure: number; // porsi hari terinvestasi
  numTrades: number;
  winRate: number | null; // dari trade yang terpasangkan
  profitFactor: number | null;
  avgWin: number | null;
  avgLoss: number | null;
  turnoverAnnual: number | null;
  benchmarkTotalReturn: number | null;
  benchmarkCagr: number | null;
  excessCagr: number | null;
  bestMonth: number | null;
  worstMonth: number | null;
  start: string;
  end: string;
  years: number;
};

export function dailyReturns(eq: Point[]): number[] {
  const out: number[] = [];
  for (let i = 1; i < eq.length; i++) {
    if (eq[i - 1].value > 0) out.push(eq[i].value / eq[i - 1].value - 1);
  }
  return out;
}

export function cagrBetween(startValue: number, endValue: number, days: number): number {
  if (startValue <= 0 || endValue <= 0 || days <= 0) return 0;
  const years = days / 365.25;
  if (endValue / startValue <= 0) return -1;
  return Math.pow(endValue / startValue, 1 / years) - 1;
}

export function computeMetrics(
  equity: Point[],
  benchmark: Point[],
  trades: TradeRecord[],
  investedFraction: number[], // porsi ekuitas yang terinvestasi per bar (0..1), sejajar equity
): Metrics {
  const n = equity.length;
  const startV = n > 0 ? equity[0].value : 0;
  const endV = n > 0 ? equity[n - 1].value : 0;
  const days = n > 1
    ? (Date.parse(equity[n - 1].date) - Date.parse(equity[0].date)) / 86400000
    : 0;
  const years = days / 365.25;
  const rets = dailyReturns(equity);

  const vol = stdev(rets) * Math.sqrt(252);
  const mu = mean(rets);
  const sharpe = stdev(rets) > 0 ? (mu / stdev(rets)) * Math.sqrt(252) : 0;
  const downside = stdev(rets.filter((r) => r < 0));
  const sortino = downside > 0 ? (mu / downside) * Math.sqrt(252) : 0;

  // Max drawdown + durasi
  let peak = -Infinity;
  let peakDate = equity[0]?.date ?? "";
  let maxDD = 0;
  let maxDDDuration = 0;
  const ddSeries: Point[] = [];
  for (const p of equity) {
    if (p.value > peak) {
      peak = p.value;
      peakDate = p.date;
    }
    const dd = peak > 0 ? p.value / peak - 1 : 0;
    ddSeries.push({ date: p.date, value: dd });
    if (dd < maxDD) maxDD = dd;
    const dur = (Date.parse(p.date) - Date.parse(peakDate)) / 86400000;
    if (dur > maxDDDuration) maxDDDuration = dur;
  }

  const cagr = cagrBetween(startV, endV, days);
  const exposure = investedFraction.length
    ? investedFraction.reduce((a, b) => a + b, 0) / investedFraction.length
    : 0;

  // Statistik trade berdasarkan nilai (round-trip per simbol)
  let wins = 0;
  let losses = 0;
  let grossWin = 0;
  let grossLoss = 0;
  const openCost = new Map<string, number>();
  const openQty = new Map<string, number>();
  for (const t of trades) {
    if (t.side === "buy") {
      openCost.set(t.symbol, (openCost.get(t.symbol) ?? 0) + t.value + t.fee);
      openQty.set(t.symbol, (openQty.get(t.symbol) ?? 0) + t.qty);
    } else {
      const q = Math.min(t.qty, openQty.get(t.symbol) ?? 0);
      if (q > 0) {
        const basis = (openCost.get(t.symbol) ?? 0) * (q / (openQty.get(t.symbol) ?? 1));
        const pnl = t.value - t.fee - basis;
        if (pnl >= 0) {
          wins++;
          grossWin += pnl;
        } else {
          losses++;
          grossLoss += -pnl;
        }
        openCost.set(t.symbol, (openCost.get(t.symbol) ?? 0) - basis);
        openQty.set(t.symbol, (openQty.get(t.symbol) ?? 0) - q);
      }
    }
  }
  const closed = wins + losses;
  const winRate = closed > 0 ? wins / closed : null;
  const profitFactor = grossLoss > 0 ? grossWin / grossLoss : null;
  const avgWin = wins > 0 ? grossWin / wins : null;
  const avgLoss = losses > 0 ? grossLoss / losses : null;

  const tradedValue = trades.reduce((a, t) => a + t.value, 0);
  const avgEquity = n > 0 ? mean(equity.map((p) => p.value)) : 0;
  const turnoverAnnual = avgEquity > 0 && years > 0 ? tradedValue / avgEquity / years : null;

  let benchmarkTotalReturn: number | null = null;
  let benchmarkCagr: number | null = null;
  if (benchmark.length > 1) {
    const bDays =
      (Date.parse(benchmark[benchmark.length - 1].date) - Date.parse(benchmark[0].date)) / 86400000;
    benchmarkTotalReturn =
      benchmark[benchmark.length - 1].value / benchmark[0].value - 1;
    benchmarkCagr = cagrBetween(benchmark[0].value, benchmark[benchmark.length - 1].value, bDays);
  }

  const monthly = monthlyReturns(equity);
  const mRets = monthly.map((m) => m.ret).filter((r) => isFinite(r));

  return {
    totalReturn: startV > 0 ? endV / startV - 1 : 0,
    cagr,
    volatility: vol,
    sharpe,
    sortino,
    maxDrawdown: maxDD,
    maxDDDurationDays: maxDDDuration,
    calmar: maxDD < 0 ? cagr / -maxDD : null,
    exposure,
    numTrades: trades.length,
    winRate,
    profitFactor,
    avgWin,
    avgLoss,
    turnoverAnnual,
    benchmarkTotalReturn,
    benchmarkCagr,
    excessCagr: benchmarkCagr != null ? cagr - benchmarkCagr : null,
    bestMonth: mRets.length ? Math.max(...mRets) : null,
    worstMonth: mRets.length ? Math.min(...mRets) : null,
    start: equity[0]?.date ?? "",
    end: equity[n - 1]?.date ?? "",
    years,
  };
}

export function monthlyReturns(eq: Point[]): { year: number; month: number; ret: number }[] {
  // Harga ekuitas pada bar terakhir tiap bulan vs bulan sebelumnya.
  const lastOfMonth = new Map<string, Point>();
  for (const p of eq) {
    const key = p.date.slice(0, 7);
    const cur = lastOfMonth.get(key);
    if (!cur || p.date > cur.date) lastOfMonth.set(key, p);
  }
  const keys = [...lastOfMonth.keys()].sort();
  const out: { year: number; month: number; ret: number }[] = [];
  for (let i = 1; i < keys.length; i++) {
    const prev = lastOfMonth.get(keys[i - 1])!;
    const cur = lastOfMonth.get(keys[i])!;
    out.push({
      year: Number(keys[i].slice(0, 4)),
      month: Number(keys[i].slice(5, 7)),
      ret: cur.value / prev.value - 1,
    });
  }
  return out;
}

export function drawdownSeries(eq: Point[]): Point[] {
  let peak = -Infinity;
  return eq.map((p) => {
    if (p.value > peak) peak = p.value;
    return { date: p.date, value: peak > 0 ? p.value / peak - 1 : 0 };
  });
}
