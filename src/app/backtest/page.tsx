"use client";

import { BacktestResults } from "./results";
import { Button, Card, CardHead, Field, Input, Notice, Select, Spinner } from "@/components/ui";
import {
  runRotation,
  runSingleStock,
  type BacktestResult,
  type RotationInput,
  type SingleStrategy,
} from "@/engine/backtest";
import {
  fetchDividends,
  fetchFinancials,
  fetchPrices,
  fetchPricesBatch,
  fetchScreener,
  supabaseConfigured,
} from "@/lib/api";
import { getSupabase } from "@/lib/supabase/client";
import { fmtDateTime, fmtNum, fmtPct } from "@/lib/format";
import { Play, Save, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";

type Mode = "single" | "rotation";

const tick = () => new Promise((r) => setTimeout(r, 30));
const isoYearsAgo = (n: number) => {
  const d = new Date();
  d.setUTCFullYear(d.getUTCFullYear() - n);
  return d.toISOString().slice(0, 10);
};

const RANK_OPTIONS: { value: string; label: string }[] = [
  { value: "per_asc", label: "PER terendah" },
  { value: "pbv_asc", label: "PBV terendah" },
  { value: "roe_desc", label: "ROE tertinggi" },
  { value: "earnings_yield_desc", label: "Earnings yield tertinggi (1/PER)" },
  { value: "div_yield_desc", label: "Dividend yield tertinggi" },
  { value: "momentum_desc", label: "Momentum 12 bulan terkuat" },
  { value: "rev_growth_desc", label: "Pertumbuhan pendapatan tercepat" },
  { value: "per_roe", label: "PER ÷ ROE terendah (Greenblatt-lite)" },
];

export default function BacktestPage() {
  const [mode, setMode] = useState<Mode>("single");
  const configured = supabaseConfigured();

  // ---- bersama
  const [years, setYears] = useState(5);
  const [commission, setCommission] = useState("0.15");
  const [slippage, setSlippage] = useState("0.1");
  const [phase, setPhase] = useState<string | null>(null);
  const [result, setResult] = useState<BacktestResult | null>(null);
  const [runError, setRunError] = useState<string | null>(null);

  // ---- saham tunggal
  const [symbol, setSymbol] = useState("BBCA");
  const [stratKind, setStratKind] = useState("ma_cross");
  const [maType, setMaType] = useState<"sma" | "ema">("sma");
  const [maFast, setMaFast] = useState("20");
  const [maSlow, setMaSlow] = useState("50");
  const [rsiPeriod, setRsiPeriod] = useState("14");
  const [rsiBuy, setRsiBuy] = useState("30");
  const [rsiSell, setRsiSell] = useState("70");
  const [lookback, setLookback] = useState("55");
  const [capitalSingle, setCapitalSingle] = useState("100000000");

  // ---- rotasi
  const [capitalRot, setCapitalRot] = useState("100000000");
  const [topN, setTopN] = useState("10");
  const [rebalance, setRebalance] = useState<"weekly" | "monthly" | "quarterly">("quarterly");
  const [rankBy, setRankBy] = useState("per_roe");
  const [fMaxPer, setFMaxPer] = useState("15");
  const [fMinPer, setFMinPer] = useState("");
  const [fMaxPbv, setFMaxPbv] = useState("");
  const [fMinRoe, setFMinRoe] = useState("12");
  const [fMaxDer, setFMaxDer] = useState("");
  const [fMinDivYield, setFMinDivYield] = useState("");
  const [fMinRevGrowth, setFMinRevGrowth] = useState("");
  const [fMinMomentum, setFMinMomentum] = useState("");
  const [fAboveSma200, setFAboveSma200] = useState(true);
  const [fMinPrice, setFMinPrice] = useState("100");
  const [fMinMarketCap, setFMinMarketCap] = useState("500"); // miliar rupiah
  const [sector, setSector] = useState("");

  // ---- tersimpan
  const [saved, setSaved] = useState<{ id: string; name: string; config: any; metrics: any; created_at: string }[]>([]);
  const [saveName, setSaveName] = useState("");
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [loggedIn, setLoggedIn] = useState(false);

  const rowsRef = useRef<Awaited<ReturnType<typeof fetchScreener>> | null>(null);
  const [sectors, setSectors] = useState<string[]>([]);

  useEffect(() => {
    if (configured) {
      getSupabase()
        .auth.getUser()
        .then(({ data }) => setLoggedIn(!!data.user));
    }
    fetchScreener()
      .then((rows) => {
        rowsRef.current = rows;
        setSectors([...new Set(rows.map((r) => r.sector).filter((s): s is string => !!s))].sort());
      })
      .catch(() => {});
  }, [configured]);

  useEffect(() => {
    if (!loggedIn) return;
    getSupabase()
      .from("saved_backtests")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(30)
      .then(({ data }) => setSaved((data as any) ?? []));
  }, [loggedIn]);

  function buildStrategy(): SingleStrategy {
    switch (stratKind) {
      case "buy_hold":
        return { kind: "buy_hold" };
      case "rsi_rev":
        return {
          kind: "rsi_rev",
          period: +rsiPeriod || 14,
          buyBelow: +rsiBuy || 30,
          sellAbove: +rsiSell || 70,
        };
      case "macd":
        return { kind: "macd" };
      case "breakout":
        return { kind: "breakout", lookback: +lookback || 55 };
      default:
        return {
          kind: "ma_cross",
          maType,
          fast: +maFast || 20,
          slow: +maSlow || 50,
        };
    }
  }

  async function run() {
    if (phase) return;
    setRunError(null);
    setResult(null);
    const costs = {
      commissionPct: parseFloat(commission) || 0,
      slippagePct: parseFloat(slippage) || 0,
    };
    const start = isoYearsAgo(years);
    const fetchFrom = isoYearsAgo(years + 2); // pemanasan indikator (SMA200 dll.)
    try {
      if (mode === "single") {
        setPhase("Mengunduh data harga…");
        await tick();
        const [candles, bench] = await Promise.all([
          fetchPrices(symbol.trim().toUpperCase(), fetchFrom),
          fetchPrices("^JKSE", fetchFrom),
        ]);
        if (candles.length < 30) throw new Error(`Data harga ${symbol} tidak tersedia. Jalankan ingestion dulu.`);
        setPhase("Menghitung simulasi…");
        await tick();
        const res = runSingleStock(candles, bench, {
          mode: "single",
          symbol: symbol.trim().toUpperCase(),
          strategy: buildStrategy(),
          start,
          initialCapital: parseFloat(capitalSingle) || 100_000_000,
          costs,
        });
        setResult(res);
      } else {
        setPhase("Menyusun universe emiten…");
        await tick();
        const rows = rowsRef.current ?? (await fetchScreener());
        rowsRef.current = rows;
        const minCap = (parseFloat(fMinMarketCap) || 0) * 1e9;
        let universe = rows.filter(
          (r) =>
            (r.market_cap ?? 0) >= minCap &&
            (parseFloat(fMinPrice) ? (r.price ?? 0) >= parseFloat(fMinPrice) : true) &&
            (!sector || r.sector === sector),
        );
        universe = universe.slice(0, 300); // batasi unduhan
        if (universe.length === 0) throw new Error("Tidak ada emiten yang lolos filter universe.");
        const syms = universe.map((r) => r.symbol);

        setPhase(`Mengunduh harga ${syms.length} emiten…`);
        await tick();
        const [prices, bench] = await Promise.all([
          fetchPricesBatch(syms, fetchFrom),
          fetchPrices("^JKSE", fetchFrom),
        ]);
        setPhase("Mengunduh laporan keuangan & dividen…");
        await tick();
        const [fins, divs] = await Promise.all([
          fetchFinancials(syms),
          fetchDividends(syms),
        ]);

        setPhase("Menghitung simulasi portofolio…");
        await tick();
        const inputs: RotationInput[] = syms
          .map((s) => ({
            symbol: s,
            candles: prices.get(s) ?? [],
            fundamentals: (fins.get(s) ?? []).map((f) => ({
              endDate: f.end_date,
              period: f.period,
              revenue: f.revenue,
              netIncome: f.net_income,
              netIncomeCommon: f.net_income_common,
              epsBasic: f.eps_basic,
              equity: f.stockholders_equity,
              totalAssets: f.total_assets,
              totalDebt: f.total_debt,
              shares: f.shares_outstanding,
            })),
            dividends: (divs.get(s) ?? []).map((d) => ({ exDate: d.ex_date, amount: d.amount })),
          }))
          .filter((i) => i.candles.length >= 30);

        const res = runRotation(inputs, bench, {
          mode: "rotation",
          filters: {
            ...(fMaxPer ? { maxPer: parseFloat(fMaxPer) } : {}),
            ...(fMinPer ? { minPer: parseFloat(fMinPer) } : {}),
            ...(fMaxPbv ? { maxPbv: parseFloat(fMaxPbv) } : {}),
            ...(fMinRoe ? { minRoePct: parseFloat(fMinRoe) } : {}),
            ...(fMaxDer ? { maxDer: parseFloat(fMaxDer) } : {}),
            ...(fMinDivYield ? { minDivYieldPct: parseFloat(fMinDivYield) } : {}),
            ...(fMinRevGrowth ? { minRevGrowthPct: parseFloat(fMinRevGrowth) } : {}),
            ...(fMinMomentum ? { minMomentumPct: parseFloat(fMinMomentum) } : {}),
            aboveSma200: fAboveSma200,
            ...(fMinPrice ? { minPrice: parseFloat(fMinPrice) } : {}),
          },
          rankBy: rankBy as never,
          topN: Math.max(1, parseInt(topN) || 10),
          rebalance,
          start,
          initialCapital: parseFloat(capitalRot) || 100_000_000,
          costs,
          lotSize: 100,
        });
        setResult(res);
      }
    } catch (e: any) {
      setRunError(String(e?.message ?? e));
    } finally {
      setPhase(null);
    }
  }

  async function saveResult() {
    if (!result) return;
    if (!configured) {
      setSaveMsg("Mode demo — menyimpan hasil butuh Supabase + login Google.");
      return;
    }
    const supabase = getSupabase();
    const { data } = await supabase.auth.getUser();
    if (!data.user) {
      setSaveMsg("Login dulu untuk menyimpan hasil backtest.");
      return;
    }
    const name = saveName.trim() || `${result.config.mode === "single" ? "Saham tunggal" : "Rotasi"} · ${new Date().toLocaleDateString("id-ID")}`;
    const { error } = await supabase.from("saved_backtests").insert({
      name,
      config: result.config,
      metrics: {
        totalReturn: result.metrics.totalReturn,
        cagr: result.metrics.cagr,
        sharpe: result.metrics.sharpe,
        maxDrawdown: result.metrics.maxDrawdown,
        numTrades: result.metrics.numTrades,
        benchmarkCagr: result.metrics.benchmarkCagr,
      },
    });
    if (error) {
      setSaveMsg(`Gagal menyimpan: ${error.message}`);
      return;
    }
    setSaveName("");
    setSaveMsg("Tersimpan.");
    const { data: list } = await supabase
      .from("saved_backtests")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(30);
    setSaved((list as any) ?? []);
  }

  async function deleteSaved(id: string) {
    const supabase = getSupabase();
    await supabase.from("saved_backtests").delete().eq("id", id);
    setSaved((s) => s.filter((x) => x.id !== id));
  }

  const num = "w-24";

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold tracking-tight">Backtest Strategi</h1>
        <p className="mt-1 text-sm text-ink2">
          Uji strategi pada data historis seluruh emiten IDX — harga harian, laporan keuangan
          kuartalan, dan dividen. Perhitungan berjalan penuh di browser Anda.
        </p>
      </div>

      {!configured ? (
        <Notice tone="info">
          Anda melihat <b>mode demo</b>: data sintetis 38 emiten + IHSG. Alur &amp; perhitungan
          backtest berjalan penuh; konfigurasikan Supabase untuk data riil ~950 emiten.
        </Notice>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-[380px_1fr]">
        <div className="space-y-4">
          <Card>
            <CardHead
              title="Konfigurasi"
              right={
                <div className="flex rounded-lg border border-line p-0.5">
                  <button
                    onClick={() => setMode("single")}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium ${mode === "single" ? "bg-accent text-zinc-950" : "text-ink2 hover:text-ink"}`}
                  >
                    Saham Tunggal
                  </button>
                  <button
                    onClick={() => setMode("rotation")}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium ${mode === "rotation" ? "bg-accent text-zinc-950" : "text-ink2 hover:text-ink"}`}
                  >
                    Rotasi Portofolio
                  </button>
                </div>
              }
            />
            <div className="space-y-4 p-4">
              {mode === "single" ? (
                <>
                  <Field label="Kode saham">
                    <Input
                      list="symbols"
                      value={symbol}
                      onChange={(e) => setSymbol(e.target.value.toUpperCase())}
                      placeholder="mis. BBCA"
                    />
                    <datalist id="symbols">
                      {(rowsRef.current ?? []).slice(0, 400).map((r) => (
                        <option key={r.symbol} value={r.symbol}>
                          {r.name}
                        </option>
                      ))}
                    </datalist>
                  </Field>
                  <Field label="Strategi">
                    <Select value={stratKind} onChange={(e) => setStratKind(e.target.value)}>
                      <option value="ma_cross">Perpotongan MA (golden/death cross)</option>
                      <option value="rsi_rev">Mean reversion RSI</option>
                      <option value="macd">MACD (signal line)</option>
                      <option value="breakout">Breakout N-hari</option>
                      <option value="buy_hold">Buy &amp; hold (pembanding)</option>
                    </Select>
                  </Field>
                  {stratKind === "ma_cross" ? (
                    <div className="grid grid-cols-3 gap-2">
                      <Field label="Tipe MA">
                        <Select value={maType} onChange={(e) => setMaType(e.target.value as "sma" | "ema")}>
                          <option value="sma">SMA</option>
                          <option value="ema">EMA</option>
                        </Select>
                      </Field>
                      <Field label="Cepat">
                        <Input inputMode="numeric" value={maFast} onChange={(e) => setMaFast(e.target.value)} />
                      </Field>
                      <Field label="Lambat">
                        <Input inputMode="numeric" value={maSlow} onChange={(e) => setMaSlow(e.target.value)} />
                      </Field>
                    </div>
                  ) : null}
                  {stratKind === "rsi_rev" ? (
                    <div className="grid grid-cols-3 gap-2">
                      <Field label="Periode">
                        <Input inputMode="numeric" value={rsiPeriod} onChange={(e) => setRsiPeriod(e.target.value)} />
                      </Field>
                      <Field label="Beli <">
                        <Input inputMode="decimal" value={rsiBuy} onChange={(e) => setRsiBuy(e.target.value)} />
                      </Field>
                      <Field label="Jual >">
                        <Input inputMode="decimal" value={rsiSell} onChange={(e) => setRsiSell(e.target.value)} />
                      </Field>
                    </div>
                  ) : null}
                  {stratKind === "breakout" ? (
                    <Field label="Lookback (hari)" hint="Beli saat penutupan = tertinggi N hari; jual saat menyentuh terendah N hari">
                      <Input inputMode="numeric" value={lookback} onChange={(e) => setLookback(e.target.value)} />
                    </Field>
                  ) : null}
                  <Field label="Modal awal (Rp)">
                    <Input inputMode="numeric" value={capitalSingle} onChange={(e) => setCapitalSingle(e.target.value)} />
                  </Field>
                </>
              ) : (
                <>
                  <Notice tone="info">
                    Setiap rebalancing, strategi memilih <b>{topN || 10} saham terbaik</b> dari
                    emiten yang lolos filter — dinilai ulang dengan rasio fundamental saat itu
                    (point-in-time, tanpa lookahead).
                  </Notice>
                  <div className="grid grid-cols-2 gap-2">
                    <Field label="Ranking">
                      <Select value={rankBy} onChange={(e) => setRankBy(e.target.value)}>
                        {RANK_OPTIONS.map((o) => (
                          <option key={o.value} value={o.value}>
                            {o.label}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <Field label="Rebalancing">
                      <Select value={rebalance} onChange={(e) => setRebalance(e.target.value as never)}>
                        <option value="weekly">Mingguan</option>
                        <option value="monthly">Bulanan</option>
                        <option value="quarterly">Kuartalan</option>
                      </Select>
                    </Field>
                    <Field label="Jumlah saham (top N)">
                      <Input inputMode="numeric" value={topN} onChange={(e) => setTopN(e.target.value)} />
                    </Field>
                    <Field label="Modal awal (Rp)">
                      <Input inputMode="numeric" value={capitalRot} onChange={(e) => setCapitalRot(e.target.value)} />
                    </Field>
                  </div>
                  <div className="border-t border-line pt-3">
                    <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink3">
                      Filter fundamental (dinilai ulang tiap rebalancing)
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <Field label="PER maks">
                        <Input inputMode="decimal" value={fMaxPer} onChange={(e) => setFMaxPer(e.target.value)} />
                      </Field>
                      <Field label="PER min">
                        <Input inputMode="decimal" value={fMinPer} onChange={(e) => setFMinPer(e.target.value)} />
                      </Field>
                      <Field label="PBV maks">
                        <Input inputMode="decimal" value={fMaxPbv} onChange={(e) => setFMaxPbv(e.target.value)} />
                      </Field>
                      <Field label="ROE min (%)">
                        <Input inputMode="decimal" value={fMinRoe} onChange={(e) => setFMinRoe(e.target.value)} />
                      </Field>
                      <Field label="DER maks">
                        <Input inputMode="decimal" value={fMaxDer} onChange={(e) => setFMaxDer(e.target.value)} />
                      </Field>
                      <Field label="Div yield min (%)">
                        <Input inputMode="decimal" value={fMinDivYield} onChange={(e) => setFMinDivYield(e.target.value)} />
                      </Field>
                      <Field label="Pertumb. pendapatan min (%)">
                        <Input inputMode="decimal" value={fMinRevGrowth} onChange={(e) => setFMinRevGrowth(e.target.value)} />
                      </Field>
                      <Field label="Momentum 12B min (%)">
                        <Input inputMode="decimal" value={fMinMomentum} onChange={(e) => setFMinMomentum(e.target.value)} />
                      </Field>
                    </div>
                    <label className="mt-3 flex items-center gap-2 text-xs text-ink2">
                      <input
                        type="checkbox"
                        checked={fAboveSma200}
                        onChange={(e) => setFAboveSma200(e.target.checked)}
                        className="h-4 w-4 accent-amber-400"
                      />
                      Hanya beli saat harga di atas SMA200
                    </label>
                  </div>
                  <div className="border-t border-line pt-3">
                    <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink3">
                      Universe awal
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <Field label="Kapitalisasi min (Rp miliar)">
                        <Input inputMode="numeric" value={fMinMarketCap} onChange={(e) => setFMinMarketCap(e.target.value)} />
                      </Field>
                      <Field label="Harga min (Rp)">
                        <Input inputMode="numeric" value={fMinPrice} onChange={(e) => setFMinPrice(e.target.value)} />
                      </Field>
                    </div>
                    <Field label="Sektor" className="mt-2">
                      <Select value={sector} onChange={(e) => setSector(e.target.value)}>
                        <option value="">Semua sektor</option>
                        {sectors.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <p className="mt-2 text-[11px] leading-relaxed text-ink3">
                      Maksimal 300 emiten teratas (sesuai kapitalisasi) diunduh per run untuk
                      menjaga kecepatan. Universe dari listing saat ini — ada survivorship bias.
                    </p>
                  </div>
                </>
              )}

              <div className="border-t border-line pt-3">
                <div className="grid grid-cols-3 gap-2">
                  <Field label="Periode">
                    <Select value={String(years)} onChange={(e) => setYears(Number(e.target.value))}>
                      {[1, 2, 3, 5, 10].map((y) => (
                        <option key={y} value={y}>
                          {y} tahun
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Komisi %">
                    <Input inputMode="decimal" value={commission} onChange={(e) => setCommission(e.target.value)} className={num} />
                  </Field>
                  <Field label="Slippage %">
                    <Input inputMode="decimal" value={slippage} onChange={(e) => setSlippage(e.target.value)} className={num} />
                  </Field>
                </div>
              </div>

              <Button variant="primary" className="w-full" onClick={run} disabled={!!phase} loading={!!phase}>
                {phase ? (
                  phase
                ) : (
                  <>
                    <Play className="h-4 w-4" /> Jalankan Backtest
                  </>
                )}
              </Button>
            </div>
          </Card>

          {loggedIn ? (
            <Card>
              <CardHead title="Backtest Tersimpan" sub="Tersimpan di akun Anda" />
              <div className="space-y-2 p-4">
                {result ? (
                  <div className="flex gap-2">
                    <Input
                      placeholder="Nama strategi…"
                      value={saveName}
                      onChange={(e) => setSaveName(e.target.value)}
                    />
                    <Button variant="outline" onClick={saveResult}>
                      <Save className="h-3.5 w-3.5" /> Simpan
                    </Button>
                  </div>
                ) : null}
                {saveMsg ? <div className="text-xs text-ink2">{saveMsg}</div> : null}
                {saved.length === 0 ? (
                  <div className="text-xs text-ink3">Belum ada backtest tersimpan.</div>
                ) : (
                  <div className="divide-y divide-line">
                    {saved.map((s) => (
                      <div key={s.id} className="flex items-center justify-between gap-2 py-2">
                        <div className="min-w-0">
                          <div className="truncate text-xs font-medium text-ink">{s.name}</div>
                          <div className="num text-[11px] text-ink3">
                            CAGR {fmtPct((s.metrics?.cagr ?? 0) * 100)} · {fmtDateTime(s.created_at)}
                          </div>
                        </div>
                        <button
                          onClick={() => deleteSaved(s.id)}
                          className="rounded p-1 text-ink3 hover:bg-down/10 hover:text-down"
                          title="Hapus"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </Card>
          ) : (
            <Card className="p-4 text-xs text-ink2">
              <a href="/login" className="text-accent underline underline-offset-2">
                Masuk dengan Google
              </a>{" "}
              untuk menyimpan hasil backtest ke akun Anda.
            </Card>
          )}
        </div>

        <div>
          {runError ? <Notice tone="error">{runError}</Notice> : null}
          {phase && !result ? (
            <Card className="p-4">
              <Spinner label={phase} />
            </Card>
          ) : null}
          {result ? (
            <BacktestResults result={result} />
          ) : !phase && !runError ? (
            <Card className="p-4">
              <div className="flex h-full min-h-72 flex-col items-center justify-center gap-3 text-center">
                <div className="text-sm font-medium text-ink">Hasil akan tampil di sini</div>
                <p className="max-w-md text-xs leading-relaxed text-ink2">
                  Mulai dari preset: <b>Rotasi Portofolio</b> dengan PER maks 15, ROE min 12%,
                  ranking PER÷ROE, 10 saham, rebalancing kuartalan — strategi value-quality
                  klasik untuk IHSG. Atau uji <b>Saham Tunggal</b> seperti golden cross BBCA.
                </p>
                <p className="text-[11px] text-ink3">
                  Data historis: {fmtNum(years, 0)} tahun · komisi &amp; slippage diterapkan ·
                  benchmark IHSG
                </p>
              </div>
            </Card>
          ) : null}
        </div>
      </div>
    </div>
  );
}
