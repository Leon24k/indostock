// MODE DEMO — dataset sintetis deterministik (bukan data riil).
// Dipakai hanya jika Supabase belum dikonfigurasi, supaya UI/flow bisa
// dicoba lokal tanpa setup. Semua nilai di-generate dari seed per simbol.
import { sma } from "@/engine/indicators";
import type { Candle } from "@/engine/backtest";
import type { DividendRow, FinancialRow, LiveQuote, ScreenerRow } from "./types";

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function gaussOf(rnd: () => number): number {
  let u = 0;
  let v = 0;
  while (u === 0) u = rnd();
  while (v === 0) v = rnd();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

type StockSpec = {
  symbol: string;
  name: string;
  sector: string;
  industry: string;
  p0: number;
  per: number;
  pbv: number;
  netMargin: number;
  der: number;
  payout: number;
  bank?: boolean;
  drift: number; // tahunan
  vol: number; // harian
  shares: number; // lembar
  baseVol: number; // volume harian
};

const S = (
  symbol: string, name: string, sector: string, industry: string,
  p0: number, per: number, pbv: number, netMargin: number, der: number,
  payout: number, bank: boolean, drift: number, vol: number, shares: number, baseVol: number,
): StockSpec => ({ symbol, name, sector, industry, p0, per, pbv, netMargin, der, payout, bank, drift, vol, shares, baseVol });

const SPECS: StockSpec[] = [
  S("BBCA", "PT Bank Central Asia Tbk", "Financial Services", "Banks", 9000, 11, 2.3, 0.53, 0.9, 0.55, true, 0.10, 0.014, 123.3e9, 60e6),
  S("BBRI", "PT Bank Rakyat Indonesia (Persero) Tbk", "Financial Services", "Banks", 4600, 8, 1.8, 0.35, 1.0, 0.7, true, 0.07, 0.017, 151.4e9, 120e6),
  S("BMRI", "PT Bank Mandiri (Persero) Tbk", "Financial Services", "Banks", 5200, 9, 1.9, 0.36, 1.0, 0.6, true, 0.09, 0.016, 90.0e9, 70e6),
  S("BBNI", "PT Bank Negara Indonesia (Persero) Tbk", "Financial Services", "Banks", 4400, 8, 1.4, 0.31, 1.1, 0.5, true, 0.06, 0.018, 37.3e9, 40e6),
  S("BRIS", "PT Bank Syariah Indonesia Tbk", "Financial Services", "Banks", 2600, 14, 2.1, 0.28, 0.8, 0.35, true, 0.12, 0.022, 39.6e9, 80e6),
  S("TLKM", "PT Telkom Indonesia (Persero) Tbk", "Utilities", "Telecom", 2900, 10, 2.2, 0.19, 0.5, 0.65, false, 0.04, 0.013, 99.1e9, 130e6),
  S("EXCL", "PT XLSmart Telecom Sejahtera Tbk", "Utilities", "Telecom", 2200, 18, 2.6, 0.14, 0.9, 0.2, false, 0.08, 0.020, 84.4e9, 45e6),
  S("ISAT", "PT Indosat Ooredoo Hutchison Tbk", "Utilities", "Telecom", 2600, 12, 3.1, 0.12, 1.1, 0.1, false, 0.11, 0.019, 11.7e9, 35e6),
  S("TOWR", "PT Sarana Menara Nusantara Tbk", "Utilities", "Telecom", 600, 9, 2.0, 0.22, 1.2, 0.3, false, 0.03, 0.016, 10.5e9, 55e6),
  S("ASII", "PT Astra International Tbk", "Industrials", "Conglomerates", 5500, 9, 1.6, 0.11, 0.6, 0.55, false, 0.05, 0.014, 40.5e9, 30e6),
  S("UNTR", "PT United Tractors Tbk", "Industrials", "Farm & Heavy Machinery", 24000, 7, 1.5, 0.13, 0.4, 0.6, false, 0.04, 0.015, 3.7e9, 5e6),
  S("ADMR", "PT Adaro Minerals Indonesia Tbk", "Energy", "Coal", 2200, 8, 2.4, 0.24, 0.5, 0.2, false, 0.14, 0.030, 10.7e9, 90e6),
  S("ANTM", "PT Aneka Tambang Tbk", "Basic Materials", "Gold", 1600, 16, 2.5, 0.15, 0.3, 0.25, false, 0.15, 0.026, 9.6e9, 200e6),
  S("INCO", "PT Vale Indonesia Tbk", "Basic Materials", "Nickel", 7200, 14, 2.7, 0.12, 0.4, 0.2, false, 0.09, 0.024, 1.0e9, 12e6),
  S("MDKA", "PT Merdeka Copper Gold Tbk", "Basic Materials", "Gold", 2400, 20, 2.2, 0.10, 0.5, 0.0, false, 0.18, 0.032, 19.4e9, 150e6),
  S("PTBA", "PT Bukit Asam Tbk", "Energy", "Coal", 2600, 6, 1.3, 0.20, 0.2, 0.7, false, 0.02, 0.018, 2.4e9, 18e6),
  S("ADRO", "PT Alamtri Resources Indonesia Tbk", "Energy", "Coal", 1300, 5, 1.1, 0.18, 0.7, 0.6, false, 0.03, 0.020, 30.8e9, 80e6),
  S("PGAS", "PT Perusahaan Gas Negara Tbk", "Utilities", "Gas Distribution", 1600, 8, 1.2, 0.11, 0.6, 0.45, false, 0.01, 0.015, 20.4e9, 60e6),
  S("ICBP", "PT Indofood CBP Sukses Makmur Tbk", "Consumer Non-Cyclicals", "Food", 9000, 14, 3.3, 0.13, 0.3, 0.55, false, 0.07, 0.013, 10.9e9, 4e6),
  S("INDF", "PT Indofood Sukses Makmur Tbk", "Consumer Non-Cyclicals", "Food", 7800, 9, 2.0, 0.10, 0.6, 0.6, false, 0.06, 0.012, 9.0e9, 8e6),
  S("KLBF", "PT Kalbe Farma Tbk", "Healthcare", "Drug Manufacturers", 1500, 18, 3.5, 0.10, 0.2, 0.45, false, 0.08, 0.014, 47.4e9, 40e6),
  S("SIDO", "PT Industri Jamu & Farmasi Sido Muncul Tbk", "Healthcare", "Drug Manufacturers", 600, 10, 4.0, 0.24, 0.0, 0.8, false, 0.02, 0.013, 6.4e9, 12e6),
  S("KAEF", "PT Kimia Farma Tbk", "Healthcare", "Drug Manufacturers", 300, 22, 1.8, 0.05, 0.4, 0.1, false, 0.16, 0.028, 6.4e9, 120e6),
  S("SMGR", "PT Semen Indonesia Tbk", "Basic Materials", "Cement", 3000, 22, 1.2, 0.02, 0.5, 0.0, false, -0.04, 0.018, 8.4e9, 25e6),
  S("INTP", "PT Indocement Tunggal Prakarsa Tbk", "Basic Materials", "Cement", 5800, 15, 1.1, 0.06, 0.1, 0.5, false, -0.02, 0.016, 3.7e9, 6e6),
  S("UNVR", "PT Unilever Indonesia Tbk", "Consumer Non-Cyclicals", "Household Products", 1700, 24, 5.0, 0.08, 0.1, 0.9, false, -0.10, 0.017, 7.6e9, 25e6),
  S("GGRM", "PT Gudang Garam Tbk", "Consumer Non-Cyclicals", "Tobacco", 14000, 12, 2.1, 0.07, 0.2, 0.75, false, -0.06, 0.015, 2.4e9, 3e6),
  S("HMSP", "PT HM Sampoerna Tbk", "Consumer Non-Cyclicals", "Tobacco", 700, 11, 3.4, 0.09, 0.1, 0.9, false, -0.03, 0.016, 120.0e9, 60e6),
  S("AMRT", "PT Sumber Alfaria Trijaya Tbk", "Consumer Cyclicals", "Retail", 3000, 20, 4.2, 0.02, 0.7, 0.2, false, 0.09, 0.015, 8.4e9, 10e6),
  S("MAPI", "PT Mitra Adiperkasa Tbk", "Consumer Cyclicals", "Retail", 1300, 17, 2.8, 0.03, 0.5, 0.3, false, 0.06, 0.017, 9.6e9, 15e6),
  S("ACES", "PT Aspirasi Hidup Indonesia Tbk", "Consumer Cyclicals", "Home Improvement", 700, 24, 6.0, 0.04, 0.4, 0.25, false, 0.05, 0.018, 8.4e9, 30e6),
  S("ERAA", "PT Erajaya Active Lifestyle Tbk", "Consumer Cyclicals", "Retail", 500, 7, 1.5, 0.02, 0.8, 0.3, false, 0.07, 0.022, 8.4e9, 45e6),
  S("MNCN", "PT Media Nusantara Citra Tbk", "Consumer Cyclicals", "Media", 500, 6, 0.9, 0.16, 0.3, 0.6, false, -0.02, 0.020, 20.7e9, 80e6),
  S("SCMA", "PT Surya Citra Media Tbk", "Consumer Cyclicals", "Media", 400, 8, 1.6, 0.18, 0.2, 0.7, false, 0.00, 0.019, 20.6e9, 70e6),
  S("JSMR", "PT Jasa Marga (Persero) Tbk", "Infrastructure", "Highways", 4800, 11, 1.7, 0.12, 1.3, 0.3, false, 0.05, 0.016, 13.5e9, 8e6),
  S("WIKA", "PT Wijaya Karya (Persero) Tbk", "Infrastructure", "Construction", 300, 28, 0.7, -0.03, 1.4, 0.0, false, -0.12, 0.028, 39.9e9, 90e6),
  S("TKIM", "PT Pabrik Kertas Tjiwi Kimia Tbk", "Basic Materials", "Paper", 3000, 10, 0.8, 0.06, 0.9, 0.1, false, 0.03, 0.021, 2.6e9, 6e6),
  S("BYAN", "PT Bayan Resources Tbk", "Energy", "Coal", 20000, 9, 4.5, 0.30, 0.4, 0.3, false, 0.13, 0.024, 30.2e9, 5e6),
];

const YEARS = 6;

function tradingDates(years: number): string[] {
  const out: string[] = [];
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  const start = new Date(d);
  start.setUTCFullYear(start.getUTCFullYear() - years);
  for (let t = new Date(start); t <= d; t.setUTCDate(t.getUTCDate() + 1)) {
    const dow = t.getUTCDay();
    if (dow !== 0 && dow !== 6) out.push(t.toISOString().slice(0, 10));
  }
  return out;
}

const tick = (p: number) => (p < 3000 ? 25 : p < 10000 ? 50 : 100);
const roundTick = (p: number) => Math.max(tick(p), Math.round(p / tick(p)) * tick(p));

type Built = {
  candles: Candle[];
  financials: FinancialRow[];
  dividends: DividendRow[];
  screener: ScreenerRow;
};

let cache: { dates: string[]; map: Map<string, Built>; jkse: Candle[] } | null = null;

function build() {
  if (cache) return cache;
  const dates = tradingDates(YEARS);
  const map = new Map<string, Built>();
  const jkse = walk(dates, mulberry32(777), 7100, 0.05, 0.009, 1, roundTick);

  for (const spec of SPECS) {
    const rnd = mulberry32(hash(spec.symbol));
    const candles = walk(dates, rnd, spec.p0, spec.drift, spec.vol, spec.baseVol, roundTick);
    const { financials, dividends } = buildFinancials(spec, dates, candles);
    const screener = buildScreenerRow(spec, candles, financials, dividends);
    map.set(spec.symbol, { candles, financials, dividends, screener });
  }
  cache = { dates, map, jkse };
  return cache;
}

function walk(
  dates: string[],
  rnd: () => number,
  p0: number,
  drift: number,
  vol: number,
  baseVol: number,
  rounder: (p: number) => number,
): Candle[] {
  const out: Candle[] = [];
  let p = p0 * Math.exp(-drift * YEARS * 0.7 - gaussOf(rnd) * vol * 8); // mulai lebih rendah, tumbuh ke p0-ish
  for (let i = 0; i < dates.length; i++) {
    const ret = drift / 252 + vol * gaussOf(rnd);
    const open = rounder(p * (1 + 0.15 * vol * gaussOf(rnd)));
    p = Math.max(100, p * Math.exp(ret));
    const close = rounder(p);
    const hi = rounder(Math.max(open, close) * (1 + Math.abs(gaussOf(rnd)) * vol * 0.5));
    const lo = rounder(Math.min(open, close) * (1 - Math.abs(gaussOf(rnd)) * vol * 0.5));
    const volume = Math.round(baseVol * Math.exp(0.5 * gaussOf(rnd)) * (1 + 4 * Math.abs(ret)));
    out.push({ date: dates[i], open, high: hi, low: lo, close, adjClose: close, volume });
  }
  return out;
}

function buildFinancials(spec: StockSpec, dates: string[], candles: Candle[]) {
  const rnd = mulberry32(hash(spec.symbol + "fin"));
  const financials: FinancialRow[] = [];
  const dividends: DividendRow[] = [];
  const closes = candles.map((c) => c.close);
  const priceAt = (iso: string) => {
    let i = 0;
    while (i < dates.length - 1 && dates[i] <= iso) i++;
    return closes[Math.max(0, i - (dates[i] > iso ? 1 : 0))] ?? closes[0];
  };
  let equity = spec.shares * (spec.p0 / spec.pbv) * 0.7;

  for (let q = YEARS * 4; q >= 1; q--) {
    const endDate = new Date();
    endDate.setUTCHours(0, 0, 0, 0);
    endDate.setUTCMonth(endDate.getUTCMonth() - q * 3 + 1, 0);
    const endIso = endDate.toISOString().slice(0, 10);
    const px = priceAt(endIso);
    const epsTtm = px / spec.per;
    const epsQ = (epsTtm / 4) * (1 + 0.12 * gaussOf(rnd));
    const niQ = epsQ * spec.shares;
    const revenueQ = niQ / spec.netMargin;
    const divPaid = spec.payout > 0 ? niQ * spec.payout * (0.4 + 0.4 * rnd()) : 0;
    equity = Math.max(spec.shares * 100, equity + niQ - divPaid);
    const debt = spec.der * equity;

    const row: FinancialRow = {
      symbol: spec.symbol,
      end_date: endIso,
      period: "quarterly",
      revenue: Math.round(revenueQ),
      gross_profit: spec.bank ? null : Math.round(revenueQ * 0.32),
      operating_income: spec.bank ? null : Math.round(niQ / 0.78),
      ebitda: spec.bank ? null : Math.round(niQ / 0.7),
      ebit: spec.bank ? null : Math.round(niQ / 0.74),
      interest_income: spec.bank ? Math.round(revenueQ) : null,
      interest_expense: spec.bank ? Math.round(revenueQ * 0.52) : null,
      net_interest_income: spec.bank ? Math.round(revenueQ * 0.48) : null,
      pretax_income: Math.round(niQ / 0.8),
      tax_provision: Math.round(niQ / 0.8 - niQ),
      net_income: Math.round(niQ),
      net_income_common: Math.round(niQ),
      eps_basic: Math.round(epsQ * 10) / 10,
      eps_diluted: Math.round(epsQ * 10) / 10,
      total_assets: Math.round((equity + equity * 1.6 + debt * 0.8) * 1),
      total_liabilities: Math.round(equity * 1.6 + debt * 0.8),
      stockholders_equity: Math.round(equity),
      cash_and_equivalents: Math.round(equity * 0.35),
      total_debt: Math.round(debt),
      net_debt: Math.round(debt - equity * 0.35),
      shares_outstanding: spec.shares,
      cf_operating: Math.round(niQ * 1.25),
      cf_investing: Math.round(-niQ * 0.18),
      cf_financing: Math.round(-divPaid * 1.1),
      capex: Math.round(-niQ * 0.16),
      free_cash_flow: Math.round(niQ * 1.09),
      dividends_paid: divPaid > 0 ? Math.round(-divPaid) : null,
    };
    financials.push(row);

    if (spec.payout > 0 && endDate.getUTCMonth() >= 3 && endDate.getUTCMonth() <= 6) {
      dividends.push({
        symbol: spec.symbol,
        ex_date: new Date(endDate.getUTCFullYear(), 6, 1).toISOString().slice(0, 10),
        amount: Math.round(epsTtm * spec.payout * (spec.bank && rnd() > 0.5 ? 0.35 : 1)),
      });
      if (spec.bank) {
        dividends.push({
          symbol: spec.symbol,
          ex_date: new Date(endDate.getUTCFullYear(), 11, 1).toISOString().slice(0, 10),
          amount: Math.round(epsTtm * spec.payout * 0.35),
        });
      }
    }
  }

  // ringkasan tahunan = gabungan 4 kuartal
  const byYear = new Map<string, FinancialRow[]>();
  for (const f of financials) {
    const y = f.end_date.slice(0, 4);
    byYear.set(y, [...(byYear.get(y) ?? []), f]);
  }
  for (const [y, rows] of byYear) {
    if (rows.length < 4) continue;
    const sum = (pick: (f: FinancialRow) => number | null): number | null => {
      const vals = rows.map(pick);
      return vals.every((v) => v != null) ? vals.reduce((a, b) => a + (b ?? 0), 0) : null;
    };
    financials.push({
      ...rows[3],
      period: "annual",
      end_date: `${y}-12-31`,
      revenue: sum((f) => f.revenue),
      net_income: sum((f) => f.net_income),
      net_income_common: sum((f) => f.net_income_common),
      pretax_income: sum((f) => f.pretax_income),
      tax_provision: sum((f) => f.tax_provision),
      eps_basic: sum((f) => f.eps_basic),
      eps_diluted: sum((f) => f.eps_diluted),
      cf_operating: sum((f) => f.cf_operating),
      capex: sum((f) => f.capex),
      free_cash_flow: sum((f) => f.free_cash_flow),
      dividends_paid: sum((f) => f.dividends_paid),
    });
  }

  financials.sort((a, b) => (a.end_date < b.end_date ? -1 : 1));
  dividends.sort((a, b) => (a.ex_date < b.ex_date ? -1 : 1));
  return { financials, dividends };
}

function buildScreenerRow(
  spec: StockSpec,
  candles: Candle[],
  financials: FinancialRow[],
  dividends: DividendRow[],
): ScreenerRow {
  const n = candles.length;
  const price = candles[n - 1].close;
  const prev = candles[n - 2]?.close ?? price;
  const closes = candles.map((c) => c.close);
  const s50 = sma(closes, 50);
  const s200 = sma(closes, 200);
  const quarters = financials.filter((f) => f.period === "quarterly");
  const last4 = quarters.slice(-4);
  const prev4 = quarters.slice(-8, -4);
  const epsTtm = last4.reduce((a, f) => a + (f.eps_basic ?? 0), 0);
  const niTtm = last4.reduce((a, f) => a + (f.net_income ?? 0), 0);
  const revTtm = last4.reduce((a, f) => a + (f.revenue ?? 0), 0);
  const revPrev = prev4.length === 4 ? prev4.reduce((a, f) => a + (f.revenue ?? 0), 0) : null;
  const equity = last4[last4.length - 1]?.stockholders_equity ?? null;
  const debt = last4[last4.length - 1]?.total_debt ?? null;
  const year = new Date().getUTCFullYear();
  const divTtm = dividends
    .filter((d) => d.ex_date > `${year - 1}-01-01`)
    .reduce((a, d) => a + d.amount, 0);
  const vol3m = candles.slice(-63).reduce((a, c) => a + c.volume, 0) / 63;
  const per = epsTtm > 0 ? price / epsTtm : null;
  return {
    symbol: spec.symbol,
    name: spec.name,
    sector: spec.sector,
    industry: spec.industry,
    price,
    change: price - prev,
    change_pct: prev > 0 ? ((price / prev - 1) * 100) : 0,
    volume: candles[n - 1].volume,
    value: price * candles[n - 1].volume,
    avg_volume_3m: Math.round(vol3m),
    market_cap: price * spec.shares,
    pe_trailing: per,
    pe_forward: per != null ? per * 0.95 : null,
    price_to_book: equity != null && equity > 0 ? price / (equity / spec.shares) : null,
    eps_ttm: epsTtm,
    dividend_yield_pct: (divTtm / price) * 100,
    week52_high: Math.max(...candles.slice(-252).map((c) => c.high)),
    week52_low: Math.min(...candles.slice(-252).map((c) => c.low)),
    sma50: s50[n - 1],
    sma200: s200[n - 1],
    market_state: "CLOSED",
    updated_at: new Date().toISOString(),
    roe_pct: equity != null && equity > 0 ? (niTtm / equity) * 100 : null,
    roa_pct: null,
    gross_margin_pct: null,
    operating_margin_pct: null,
    net_margin_pct: revTtm > 0 ? (niTtm / revTtm) * 100 : null,
    debt_to_equity: equity != null && equity > 0 && debt != null ? debt / equity : null,
    current_ratio: null,
    quick_ratio: null,
    revenue_growth_pct: revPrev != null && revPrev > 0 ? (revTtm / revPrev - 1) * 100 : null,
    earnings_growth_pct: null,
    peg: per != null ? per / 12 : null,
    price_to_sales: null,
    payout_ratio_pct: epsTtm > 0 && divTtm > 0 ? (divTtm / epsTtm) * 100 : null,
    book_value: equity != null ? equity / spec.shares : null,
    recommendation: per != null && per < 10 ? "buy" : per != null && per < 18 ? "hold" : "underperform",
    target_mean: Math.round(price * (1.05 + 0.35 * mulberry32(hash(spec.symbol))())),
    f_dividend_yield_pct: (divTtm / price) * 100,
  };
}

// ---------- API publik (dipakai src/lib/api.ts) ----------

export function demoScreenerRows(): ScreenerRow[] {
  const { map, jkse, dates } = build();
  const rows = [...map.values()].map((b) => b.screener);
  const n = jkse.length;
  rows.push({
    ...buildScreenerRow(
      { symbol: "^JKSE", name: "IDX Composite", sector: "INDEX", industry: "INDEX", p0: 7100, per: 0, pbv: 0, netMargin: 0, der: 0, payout: 0, drift: 0, vol: 0, shares: 1, baseVol: 0 },
      jkse,
      [],
      [],
    ),
    symbol: "^JKSE",
    change: jkse[n - 1].close - jkse[n - 2].close,
    market_state: "CLOSED",
    updated_at: new Date().toISOString(),
  } as ScreenerRow);
  void dates;
  return rows.sort((a, b) => (b.market_cap ?? 0) - (a.market_cap ?? 0));
}

export function demoPrices(symbol: string, from?: string): Candle[] {
  const { map, jkse } = build();
  const c = symbol === "^JKSE" ? jkse : map.get(symbol)?.candles;
  if (!c) return [];
  return from ? c.filter((x) => x.date >= from) : c;
}

export function demoPricesBatch(symbols: string[], from: string): Map<string, Candle[]> {
  const out = new Map<string, Candle[]>();
  for (const s of symbols) {
    const c = demoPrices(s, from);
    if (c.length) out.set(s, c);
  }
  return out;
}

export function demoFinancialsMap(symbols: string[]): Map<string, FinancialRow[]> {
  const { map } = build();
  const out = new Map<string, FinancialRow[]>();
  for (const s of symbols) {
    const f = map.get(s)?.financials;
    if (f) out.set(s, f);
  }
  return out;
}

export function demoDividendsMap(symbols: string[]): Map<string, DividendRow[]> {
  const { map } = build();
  const out = new Map<string, DividendRow[]>();
  for (const s of symbols) {
    const d = map.get(s)?.dividends;
    if (d) out.set(s, d);
  }
  return out;
}

export function demoOneStock(symbol: string): ScreenerRow | null {
  if (symbol === "^JKSE") return demoScreenerRows().find((r) => r.symbol === "^JKSE") ?? null;
  return build().map.get(symbol)?.screener ?? null;
}

export function demoQuotes(symbols: string[]): Record<string, LiveQuote> {
  const out: Record<string, LiveQuote> = {};
  for (const s of symbols) {
    const c = demoPrices(s);
    if (c.length < 2) continue;
    const last = c[c.length - 1];
    const prev = c[c.length - 2];
    out[s] = {
      symbol: s,
      price: last.close,
      change_pct: ((last.close / prev.close - 1) * 100),
      previous_close: prev.close,
      day_high: last.high,
      day_low: last.low,
      volume: last.volume,
      market_state: "CLOSED",
    };
  }
  return out;
}

export const DEMO_MODE = true;
