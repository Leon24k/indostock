"use client";

import { LineChart, PriceChart } from "@/components/charts";
import { Badge, Button, Card, CardHead, Notice, Skeleton, Spinner } from "@/components/ui";
import type { Candle } from "@/engine/backtest";
import {
  fetchDividends,
  fetchFinancials,
  fetchOneStock,
  fetchPrices,
  supabaseConfigured,
} from "@/lib/api";
import { dirClass, fmtDate, fmtNum, fmtPct, fmtRp, fmtRpCompact } from "@/lib/format";
import type { DividendRow, FinancialRow, LiveQuote, ScreenerRow } from "@/lib/types";
import { Star } from "lucide-react";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

const RANGES = [
  { label: "3M", days: 90 },
  { label: "6M", days: 180 },
  { label: "1T", days: 365 },
  { label: "5T", days: 365 * 5 },
  { label: "Maks", days: Infinity },
] as const;

export default function StockPage() {
  const params = useParams<{ symbol: string }>();
  const symbol = decodeURIComponent(String(params.symbol ?? "")).toUpperCase();

  const [info, setInfo] = useState<ScreenerRow | null>(null);
  const [candles, setCandles] = useState<Candle[] | null>(null);
  const [financials, setFinancials] = useState<FinancialRow[]>([]);
  const [dividends, setDividends] = useState<DividendRow[]>([]);
  const [live, setLive] = useState<LiveQuote | null>(null);
  const [range, setRange] = useState<number>(365);
  const [lapkeuMode, setLapkeuMode] = useState<"quarterly" | "annual">("quarterly");
  const [starred, setStarred] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (!symbol) return;
    setLoading(true);
    Promise.all([
      fetchOneStock(symbol),
      fetchPrices(symbol),
      fetchFinancials([symbol]).then((m) => m.get(symbol) ?? []),
      fetchDividends([symbol]).then((m) => m.get(symbol) ?? []),
    ])
      .then(([i, c, f, d]) => {
        if (!i && c.length === 0) setNotFound(true);
        setInfo(i);
        setCandles(c);
        setFinancials(f);
        setDividends(d);
      })
      .catch(() => setNotFound(true))
      .finally(() => setLoading(false));
    fetch(`/api/quote?symbols=${encodeURIComponent(symbol)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => setLive(j?.quotes?.[symbol] ?? null))
      .catch(() => {});
  }, [symbol]);

  const shown = useMemo(() => {
    if (!candles) return [];
    if (range === Infinity) return candles;
    const cut = candles[candles.length - 1].date;
    const d = new Date(cut + "T00:00:00Z");
    d.setUTCDate(d.getUTCDate() - range);
    const from = d.toISOString().slice(0, 10);
    return candles.filter((c) => c.date >= from);
  }, [candles, range]);

  const perf = useMemo(() => {
    if (!candles || candles.length < 2) return null;
    const last = candles[candles.length - 1];
    const pct = (days: number): string => {
      if (candles.length < 2) return "—";
      const target = new Date(last.date + "T00:00:00Z");
      target.setUTCDate(target.getUTCDate() - days);
      const iso = target.toISOString().slice(0, 10);
      let base: Candle | undefined;
      for (const c of candles) {
        if (c.date <= iso) base = c;
        else break;
      }
      if (!base) base = candles[0];
      return fmtPct((last.adjClose / base.adjClose - 1) * 100);
    };
    return { m1: pct(30), m3: pct(90), y1: pct(365), y5: pct(365 * 5) };
  }, [candles]);

  const price = live?.price ?? info?.price ?? null;
  const changePct = live?.change_pct ?? info?.change_pct ?? null;

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-20" />
        <Skeleton className="h-96" />
      </div>
    );
  }
  if (notFound) {
    return (
      <Notice tone="error">
        Emiten <b>{symbol}</b> tidak ditemukan. Periksa kode, atau jalankan ulang ingestion jika
        emiten baru.
      </Notice>
    );
  }

  const periods = [...financials]
    .filter((f) => f.period === lapkeuMode)
    .sort((a, b) => (a.end_date < b.end_date ? 1 : -1))
    .slice(0, 6);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight">{symbol}</h1>
            <WatchStar symbol={symbol} starred={starred} onChange={setStarred} />
          </div>
          <div className="mt-1 text-sm text-ink2">
            {info?.name ?? "—"} {info?.sector ? `· ${info.sector}` : ""}
          </div>
        </div>
        <div className="text-right">
          <div className="num text-3xl font-bold">{fmtRp(price)}</div>
          <div className={`num text-sm font-medium ${dirClass(changePct)}`}>
            {fmtPct(changePct)} {live?.market_state ? `· ${live.market_state}` : ""}
          </div>
        </div>
      </div>

      <Card className="p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-1">
            {RANGES.map((r) => (
              <Button
                key={r.label}
                size="sm"
                variant={range === r.days ? "primary" : "outline"}
                onClick={() => setRange(r.days)}
              >
                {r.label}
              </Button>
            ))}
          </div>
          {perf ? (
            <div className="num flex gap-4 text-xs text-ink2">
              <span>1B {perf.m1}</span>
              <span>3B {perf.m3}</span>
              <span>1T {perf.y1}</span>
              <span>5T {perf.y5}</span>
            </div>
          ) : null}
        </div>
        {shown.length > 0 ? (
          <PriceChart candles={shown} />
        ) : (
          <Spinner label="Memuat grafik…" />
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <div className="mb-4 text-sm font-semibold">Rasio Fundamental</div>
          <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
            <M label="PER (trailing)" value={fmtNum(info?.pe_trailing ?? null, 1)} />
            <M label="PER (forward)" value={fmtNum(info?.pe_forward ?? null, 1)} />
            <M label="PBV" value={fmtNum(info?.price_to_book ?? null, 2)} />
            <M label="PEG" value={fmtNum(info?.peg ?? null, 2)} />
            <M label="ROE" value={info?.roe_pct != null ? `${fmtNum(info.roe_pct, 1)}%` : "—"} />
            <M label="ROA" value={info?.roa_pct != null ? `${fmtNum(info.roa_pct, 1)}%` : "—"} />
            <M label="Margin Bersih" value={info?.net_margin_pct != null ? `${fmtNum(info.net_margin_pct, 1)}%` : "—"} />
            <M label="DER" value={fmtNum(info?.debt_to_equity ?? null, 2)} />
            <M label="Div Yield" value={info?.dividend_yield_pct != null ? `${fmtNum(info.dividend_yield_pct, 2)}%` : "—"} />
            <M label="Payout Ratio" value={info?.payout_ratio_pct != null ? `${fmtNum(info.payout_ratio_pct, 1)}%` : "—"} />
            <M label="EPS (TTM)" value={fmtRp(info?.eps_ttm ?? null)} />
            <M label="Nilai Buku/Saham" value={fmtRp(info?.book_value ?? null)} />
            <M label="Kapitalisasi" value={fmtRpCompact(info?.market_cap ?? null)} />
            <M label="Range 52M" value={info ? `${fmtNum(info.week52_low, 0)} – ${fmtNum(info.week52_high, 0)}` : "—"} />
            <M label="Pertumb. Pendapatan" value={info?.revenue_growth_pct != null ? `${fmtNum(info.revenue_growth_pct, 1)}%` : "—"} />
            <M label="Pertumb. Laba" value={info?.earnings_growth_pct != null ? `${fmtNum(info.earnings_growth_pct, 1)}%` : "—"} />
          </div>
          {info?.recommendation ? (
            <div className="mt-5 flex flex-wrap items-center gap-2 text-xs text-ink2">
              <Badge tone="accent">Konsensus analis: {info.recommendation.replace("_", " ")}</Badge>
              {info.target_mean ? (
                <span>
                  Target rata-rata <b className="num text-ink">{fmtRp(info.target_mean)}</b>
                </span>
              ) : null}
            </div>
          ) : null}
        </Card>

        <Card>
          <CardHead title="Dividen" sub={`${dividends.length} pembayaran tercatat`} />
          <div className="max-h-80 overflow-y-auto">
            {dividends.length === 0 ? (
              <div className="px-4 py-6 text-xs text-ink3">
                Tidak ada riwayat dividen (atau belum di-injest — jalankan ingest:dividends).
              </div>
            ) : (
              <table className="w-full text-sm">
                <tbody>
                  {[...dividends]
                    .reverse()
                    .slice(0, 30)
                    .map((d) => (
                      <tr key={`${d.ex_date}-${d.amount}`} className="border-b border-line/50 last:border-0">
                        <td className="px-4 py-2 text-ink2">{fmtDate(d.ex_date)}</td>
                        <td className="num px-4 py-2 text-right font-medium">{fmtRp(d.amount)}</td>
                        <td className="num px-4 py-2 text-right text-xs text-ink3">
                          {price ? `${((d.amount / price) * 100).toFixed(2)}%` : ""}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            )}
          </div>
        </Card>
      </div>

      <Card>
        <CardHead
          title="Laporan Keuangan"
          sub="Sumber: Yahoo fundamentals-timeseries via idx CLI"
          right={
            <div className="flex gap-1">
              <Button
                size="sm"
                variant={lapkeuMode === "quarterly" ? "primary" : "outline"}
                onClick={() => setLapkeuMode("quarterly")}
              >
                Kuartalan
              </Button>
              <Button
                size="sm"
                variant={lapkeuMode === "annual" ? "primary" : "outline"}
                onClick={() => setLapkeuMode("annual")}
              >
                Tahunan
              </Button>
            </div>
          }
        />
        {periods.length === 0 ? (
          <div className="px-4 py-6 text-xs text-ink3">
            Data lapkeu belum tersedia untuk {symbol}. Jalankan <code>npm run ingest:financials</code>.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-sm">
              <thead>
                <tr className="border-b border-line">
                  <th className="px-4 py-2 text-left text-[11px] font-semibold uppercase tracking-wide text-ink3">
                    Metrik
                  </th>
                  {periods.map((p) => (
                    <th key={p.end_date} className="num px-4 py-2 text-right text-xs font-semibold text-ink2">
                      {fmtDate(p.end_date)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(
                  [
                    ["Pendapatan", "revenue"],
                    ["Laba Kotor", "gross_profit"],
                    ["Laba Operasi", "operating_income"],
                    ["Laba Sebelum Pajak", "pretax_income"],
                    ["Laba Bersih", "net_income"],
                    ["EPS (dasar)", "eps_basic"],
                    ["Total Aset", "total_assets"],
                    ["Total Liabilitas", "total_liabilities"],
                    ["Ekuitas", "stockholders_equity"],
                    ["Kas & Setara", "cash_and_equivalents"],
                    ["Total Utang", "total_debt"],
                    ["Arus Kas Operasi", "cf_operating"],
                    ["Capex", "capex"],
                    ["Arus Kas Bebas", "free_cash_flow"],
                  ] as const
                ).map(([label, key]) => (
                  <tr key={key} className="border-b border-line/50">
                    <td className="px-4 py-2 text-ink2">{label}</td>
                    {periods.map((p) => {
                      const v = p[key];
                      return (
                        <td key={p.end_date} className="num px-4 py-2 text-right">
                          {key === "eps_basic" ? fmtRp(v) : fmtRpCompact(v)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {candles && candles.length > 40 ? (
        <Card className="p-4">
          <div className="mb-3 text-sm font-semibold">Kinerja Historis (total return, disesuaikan dividen)</div>
          <LineChart
            height={240}
            series={[
              {
                label: `${symbol} (nilai Rp100rb)`,
                color: "#fbbf24",
                points: shown.map((c, i) => ({
                  date: c.date,
                  value: i === 0 ? 100000 : 100000 * (c.adjClose / shown[0].adjClose),
                })),
              },
            ]}
          />
        </Card>
      ) : null}
    </div>
  );
}

function M({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-[11px] text-ink3">{label}</div>
      <div className="num mt-0.5 text-sm font-semibold text-ink">{value}</div>
    </div>
  );
}

function WatchStar({
  symbol,
  starred,
  onChange,
}: {
  symbol: string;
  starred: boolean;
  onChange: (v: boolean) => void;
}) {
  const [busy, setBusy] = useState(false);
  async function toggle() {
    if (busy) return;
    if (!supabaseConfigured()) {
      window.location.href = "/login";
      return;
    }
    const { getSupabase } = await import("@/lib/supabase/client");
    const supabase = getSupabase();
    const { data } = await supabase.auth.getUser();
    if (!data.user) {
      window.location.href = "/login";
      return;
    }
    setBusy(true);
    if (starred) {
      await supabase.from("watchlist").delete().eq("symbol", symbol);
      onChange(false);
    } else {
      const { error } = await supabase.from("watchlist").insert({ symbol });
      if (!error) onChange(true);
    }
    setBusy(false);
  }
  return (
    <button
      onClick={toggle}
      title={starred ? "Hapus dari watchlist" : "Tambah ke watchlist"}
      className="rounded-lg p-1.5 text-ink3 transition-colors hover:bg-panel2 hover:text-accent"
    >
      <Star className={`h-5 w-5 ${starred ? "fill-accent text-accent" : ""}`} />
    </button>
  );
}
