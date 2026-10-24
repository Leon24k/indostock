"use client";

import { Badge, Button, Card, CardHead, Field, Input, Notice, Select, Spinner } from "@/components/ui";
import { BacktestResult } from "@/engine/backtest";
import { fmtNum, fmtPct, fmtRp, fmtRpCompact, fmtDate } from "@/lib/format";
import { LineChart } from "@/components/charts";
import { useMemo, useState } from "react";

export function BacktestResults({ result }: { result: BacktestResult }) {
  const [showAllTrades, setShowAllTrades] = useState(false);
  const m = result.metrics;
  const monthly = useMemo(() => monthlyGrid(result), [result]);
  const trades = showAllTrades ? result.trades : result.trades.slice(0, 40);

  return (
    <div className="space-y-4">
      {result.warnings.length > 0 ? (
        <Notice tone="warn">
          <ul className="list-disc space-y-1 pl-4">
            {result.warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </Notice>
      ) : null}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <MetricCard label="Total Return" value={fmtPct(m.totalReturn * 100)} tone={m.totalReturn} />
        <MetricCard label="CAGR" value={fmtPct(m.cagr * 100)} sub={m.benchmarkCagr != null ? `IHSG ${fmtPct(m.benchmarkCagr * 100)}` : undefined} tone={m.cagr} />
        <MetricCard label="Sharpe" value={fmtNum(m.sharpe)} />
        <MetricCard label="Sortino" value={fmtNum(m.sortino)} />
        <MetricCard label="Max Drawdown" value={fmtPct(m.maxDrawdown * 100)} sub={`${Math.round(m.maxDDDurationDays)} hari`} tone={m.maxDrawdown} />
        <MetricCard label="Volatilitas" value={fmtPct(m.volatility * 100)} />
        <MetricCard label="Win Rate" value={m.winRate != null ? fmtPct(m.winRate * 100, 1) : "—"} sub={`${m.numTrades} transaksi`} />
        <MetricCard label="Profit Factor" value={m.profitFactor != null ? fmtNum(m.profitFactor) : "—"} />
        <MetricCard label="Rata2 Win / Loss" value={m.avgWin != null && m.avgLoss != null ? `${fmtRpCompact(m.avgWin)} / ${fmtRpCompact(m.avgLoss)}` : "—"} />
        <MetricCard label="Exposure" value={fmtPct(m.exposure * 100, 0)} />
        <MetricCard label="Turnover / Tahun" value={m.turnoverAnnual != null ? `${fmtNum(m.turnoverAnnual, 1)}×` : "—"} />
        <MetricCard label="Bulan Terbaik / Terburuk" value={m.bestMonth != null && m.worstMonth != null ? `${fmtPct(m.bestMonth * 100, 1)} / ${fmtPct(m.worstMonth * 100, 1)}` : "—"} />
      </div>

      <Card className="p-4">
        <div className="mb-3 flex items-center justify-between">
          <div className="text-sm font-semibold">Kurva Ekuitas vs IHSG</div>
          <div className="num text-xs text-ink2">
            {fmtDate(m.start)} → {fmtDate(m.end)} · {fmtNum(m.years, 1)} tahun
          </div>
        </div>
        <LineChart
          height={320}
          series={[
            { label: "Strategi", color: "#fbbf24", points: result.equity },
            { label: "IHSG (benchmark)", color: "#94a3b8", points: result.benchmark },
          ]}
        />
      </Card>

      <Card className="p-4">
        <div className="mb-3 text-sm font-semibold">Drawdown</div>
        <LineChart height={160} series={[{ label: "Drawdown", color: "#f87171", points: result.drawdown }]} percentFormat />
      </Card>

      <Card className="p-4">
        <div className="mb-3 text-sm font-semibold">Return Bulanan</div>
        <div className="overflow-x-auto">
          <table className="min-w-[720px] text-xs">
            <thead>
              <tr className="text-ink3">
                <th className="px-2 py-1 text-left">Tahun</th>
                {["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"].map((b) => (
                  <th key={b} className="px-2 py-1 text-center">{b}</th>
                ))}
                <th className="px-2 py-1 text-right">Setahun</th>
              </tr>
            </thead>
            <tbody className="num">
              {monthly.map((row) => (
                <tr key={row.year}>
                  <td className="px-2 py-1 font-semibold text-ink2">{row.year}</td>
                  {row.months.map((ret, i) => (
                    <td key={i} className="p-0.5">
                      {ret == null ? (
                        <div className="rounded py-1 text-center text-ink3">·</div>
                      ) : (
                        <div
                          className={`rounded py-1 text-center ${ret >= 0 ? "bg-up/15 text-up" : "bg-down/15 text-down"}`}
                        >
                          {(ret * 100).toFixed(1)}
                        </div>
                      )}
                    </td>
                  ))}
                  <td className={`px-2 py-1 text-right font-semibold ${row.yearTotal >= 0 ? "text-up" : "text-down"}`}>
                    {(row.yearTotal * 100).toFixed(1)}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {result.holdingsAtEnd.length > 0 ? (
        <Card>
          <CardHead title="Posisi Akhir" sub={`${result.holdingsAtEnd.length} saham tersimpan`} />
          <table className="w-full text-sm">
            <tbody>
              {[...result.holdingsAtEnd]
                .sort((a, b) => b.value - a.value)
                .map((h) => (
                  <tr key={h.symbol} className="border-b border-line/50 last:border-0">
                    <td className="px-4 py-2 font-semibold">{h.symbol}</td>
                    <td className="num px-4 py-2 text-right text-ink2">
                      {fmtNum(h.qty, 0)} lembar × {fmtRp(h.lastPrice)}
                    </td>
                    <td className="num px-4 py-2 text-right">{fmtRpCompact(h.value)}</td>
                    <td className="num px-4 py-2 text-right text-ink2">{h.weightPct.toFixed(1)}%</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </Card>
      ) : null}

      <Card>
        <CardHead
          title="Riwayat Transaksi"
          sub={`${result.trades.length} transaksi (biaya sudah dipotong dari ekuitas)`}
          right={
            result.trades.length > 40 ? (
              <Button size="sm" variant="outline" onClick={() => setShowAllTrades((v) => !v)}>
                {showAllTrades ? "Tampilkan 40 pertama" : `Tampilkan semua (${result.trades.length})`}
              </Button>
            ) : undefined
          }
        />
        {result.trades.length === 0 ? (
          <div className="px-4 py-6 text-xs text-ink3">Tidak ada transaksi pada periode ini.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b border-line text-[11px] uppercase tracking-wide text-ink3">
                  <th className="px-4 py-2 text-left">Tanggal</th>
                  <th className="px-4 py-2 text-left">Aksi</th>
                  <th className="px-4 py-2 text-left">Saham</th>
                  <th className="px-4 py-2 text-right">Lembar</th>
                  <th className="px-4 py-2 text-right">Harga</th>
                  <th className="px-4 py-2 text-right">Nilai</th>
                  <th className="px-4 py-2 text-right">Biaya</th>
                  <th className="px-4 py-2 text-left">Alasan</th>
                </tr>
              </thead>
              <tbody className="num">
                {trades.map((t, i) => (
                  <tr key={i} className="border-b border-line/50">
                    <td className="px-4 py-2 text-ink2">{fmtDate(t.date)}</td>
                    <td className="px-4 py-2">
                      <Badge tone={t.side === "buy" ? "up" : "down"}>
                        {t.side === "buy" ? "BELI" : "JUAL"}
                      </Badge>
                    </td>
                    <td className="px-4 py-2 font-semibold">{t.symbol}</td>
                    <td className="px-4 py-2 text-right">{fmtNum(t.qty, t.qty < 10 ? 2 : 0)}</td>
                    <td className="px-4 py-2 text-right">{fmtRp(t.price)}</td>
                    <td className="px-4 py-2 text-right">{fmtRpCompact(t.value)}</td>
                    <td className="px-4 py-2 text-right text-ink3">{fmtRpCompact(t.fee)}</td>
                    <td className="px-4 py-2 text-xs text-ink3">{t.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Notice tone="info">
        <b>Metodologi & asumsi.</b> Return dihitung dari harga penutupan yang disesuaikan split
        &amp; dividen (total return). Mode saham tunggal: sinyal bar t dieksekusi penutupan bar
        t+1. Mode rotasi: rebalancing pada penutupan, lot {result.config.mode === "rotation" ? result.config.lotSize : 100} lembar.
        Rasio fundamental dihitung point-in-time — hanya laporan keuangan yang telah dipublikasikan
        (lag 60 hari) yang dipakai. Universe diambil dari emiten yang tercatat saat ini
        (ada survivorship bias). Backtest bukan jaminan performa masa depan.
      </Notice>
    </div>
  );
}

function MetricCard({
  label,
  value,
  sub,
  tone,
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: number | null;
}) {
  const toneClass =
    tone == null ? "" : tone > 0.0001 ? "text-up" : tone < -0.0001 ? "text-down" : "";
  return (
    <div className="rounded-lg border border-line bg-panel px-3.5 py-3">
      <div className="text-[11px] text-ink3">{label}</div>
      <div className={`num mt-1 text-base font-bold ${toneClass}`}>{value}</div>
      {sub ? <div className="num mt-0.5 text-[11px] text-ink3">{sub}</div> : null}
    </div>
  );
}

function monthlyGrid(result: BacktestResult) {
  const eq = result.equity;
  const byMonth = new Map<string, number>();
  let prev: number | null = null;
  let prevKey = "";
  for (const p of eq) {
    const key = p.date.slice(0, 7);
    if (key !== prevKey) {
      if (prev != null && prev > 0) byMonth.set(prevKey, p.value / prev - 1);
      prevKey = key;
      prev = p.value;
    }
    prev = p.value;
  }
  const years = [...new Set([...byMonth.keys()].map((k) => k.slice(0, 4)))].sort();
  return years.map((y) => {
    const months: (number | null)[] = [];
    for (let mIdx = 1; mIdx <= 12; mIdx++) {
      const key = `${y}-${String(mIdx).padStart(2, "0")}`;
      months.push(byMonth.get(key) ?? null);
    }
    let yearTotal = 1;
    let complete = true;
    for (const r of months) {
      if (r == null) complete = false;
      else yearTotal *= 1 + r;
    }
    return { year: Number(y), months, yearTotal: complete ? yearTotal - 1 : NaN };
  });
}
