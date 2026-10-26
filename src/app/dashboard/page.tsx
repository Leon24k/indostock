"use client";

import { Card, CardHead, EmptyState, Notice, Skeleton, Stat } from "@/components/ui";
import { fetchIngestLog, fetchScreener, supabaseConfigured } from "@/lib/api";
import { dirClass, fmtDateTime, fmtNum, fmtPct, fmtRp, fmtRpCompact } from "@/lib/format";
import type { IngestLogRow, LiveQuote, ScreenerRow } from "@/lib/types";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

export default function DashboardPage() {
  const [rows, setRows] = useState<ScreenerRow[] | null>(null);
  const [ihsg, setIhsg] = useState<LiveQuote | null>(null);
  const [log, setLog] = useState<IngestLogRow[]>([]);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    fetchScreener()
      .then(setRows)
      .catch((e) => setErr(String(e.message ?? e)));
    fetchIngestLog(8).then(setLog).catch(() => {});
    fetch("/api/quote?symbols=%5EJKSE")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => setIhsg(j?.quotes?.["^JKSE"] ?? null))
      .catch(() => {});
  }, []);

  const stats = useMemo(() => {
    if (!rows) return null;
    const withChg = rows.filter(
      (r) => r.change_pct != null && r.price != null && r.sector !== "INDEX",
    );
    const advancing = withChg.filter((r) => (r.change_pct ?? 0) > 0).length;
    const declining = withChg.filter((r) => (r.change_pct ?? 0) < 0).length;
    const liquid = withChg.filter((r) => (r.value ?? 0) > 1e9);
    const gainers = [...liquid].sort((a, b) => (b.change_pct ?? 0) - (a.change_pct ?? 0)).slice(0, 8);
    const losers = [...liquid].sort((a, b) => (a.change_pct ?? 0) - (b.change_pct ?? 0)).slice(0, 8);
    const active = [...liquid].sort((a, b) => (b.value ?? 0) - (a.value ?? 0)).slice(0, 8);
    return { advancing, declining, total: withChg.length, gainers, losers, active };
  }, [rows]);

  if (!supabaseConfigured()) {
    // Mode demo: data sintetis dimuat lewat api.ts; banner status ada di navigasi.
  } else if (err) {
    return (
      <div className="mx-auto max-w-2xl py-10">
        <Notice tone="error">
          Gagal memuat data: {err}. Pastikan migrasi awal <code>supabase/migrations</code> sudah dijalankan
          dan ingestion sudah berjalan minimal sekali.
        </Notice>
      </div>
    );
  }

  const lastPrice = log.find((l) => l.kind === "quotes");
  const lastFund = log.find((l) => l.kind === "financials" || l.kind === "fundamentals");

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold tracking-tight">Dashboard Pasar</h1>
        <p className="mt-1 text-sm text-ink2">
          Ringkasan IHSG dan emiten teraktif dari data ingestion terakhir.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card className="p-5">
          {ihsg || rows ? (
            <Stat
              label="IHSG · IDX Composite"
              value={ihsg?.price != null ? fmtNum(ihsg.price, 2) : "…"}
              sub={
                ihsg?.change_pct != null ? (
                  <span className={dirClass(ihsg.change_pct)}>
                    {fmtPct(ihsg.change_pct)} hari ini · {ihsg.market_state ?? ""}
                  </span>
                ) : (
                  "Live quote tidak tersedia, menunggu refresh"
                )
              }
            />
          ) : (
            <Skeleton className="h-14" />
          )}
        </Card>
        <Card className="p-5">
          {stats ? (
            <div>
              <Stat
                label="Lebar Pasar"
                value={`${stats.advancing} naik · ${stats.declining} turun`}
                sub={`dari ${stats.total} emiten terpantau`}
              />
              <div className="mt-3 flex h-1.5 overflow-hidden rounded-full bg-down/60">
                <div
                  className="bg-up"
                  style={{
                    width: `${(stats.advancing / Math.max(1, stats.total)) * 100}%`,
                  }}
                />
              </div>
            </div>
          ) : (
            <Skeleton className="h-14" />
          )}
        </Card>
        <Card className="p-5">
          {log.length > 0 ? (
            <div className="space-y-1 text-xs">
              <div className="text-ink2">Data terakhir diperbarui</div>
              <div>
                Harga harian:{" "}
                {lastPrice ? (
                  <span className="text-ink">{fmtDateTime(lastPrice.finished_at ?? lastPrice.started_at)}</span>
                ) : (
                  <span className="text-ink3">belum ada</span>
                )}
              </div>
              <div>
                Fundamental/lapkeu:{" "}
                {lastFund ? (
                  <span className="text-ink">{fmtDateTime(lastFund.finished_at ?? lastFund.started_at)}</span>
                ) : (
                  <span className="text-ink3">belum ada</span>
                )}
              </div>
            </div>
          ) : (
            <Skeleton className="h-14" />
          )}
        </Card>
      </div>

      {rows && rows.length === 0 ? (
        <Card>
          <EmptyState
            title="Belum ada data"
            hint="Jalankan ingestion pertama kali: npm run ingest:quotes && npm run ingest:indexes && npm run ingest:history (lihat README), atau tunggu GitHub Actions selesai."
          />
        </Card>
      ) : null}

      {stats ? (
        <div className="grid gap-4 lg:grid-cols-3">
          <MoverCard title="Top Gainers" sub="nilai transaksi > Rp 1 M" rows={stats.gainers} metric={(r) => fmtPct(r.change_pct)} metricClass={(r) => dirClass(r.change_pct)} />
          <MoverCard title="Top Losers" sub="nilai transaksi > Rp 1 M" rows={stats.losers} metric={(r) => fmtPct(r.change_pct)} metricClass={(r) => dirClass(r.change_pct)} />
          <MoverCard title="Teraktif" sub="berdasar nilai transaksi" rows={stats.active} metric={(r) => fmtRpCompact(r.value)} />
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Card key={i} className="p-5">
              <Skeleton className="h-48" />
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

function MoverCard({
  title,
  sub,
  rows,
  metric,
  metricClass,
}: {
  title: string;
  sub: string;
  rows: ScreenerRow[];
  metric: (r: ScreenerRow) => string;
  metricClass?: (r: ScreenerRow) => string;
}) {
  return (
    <Card>
      <CardHead title={title} sub={sub} />
      <table className="w-full text-sm">
        <tbody>
          {rows.map((r) => (
            <tr key={r.symbol} className="border-b border-line/60 last:border-0 hover:bg-panel2">
              <td className="px-4 py-2">
                <Link href={`/stock/${r.symbol}`} className="font-semibold text-ink hover:text-accent">
                  {r.symbol}
                </Link>
                <div className="max-w-44 truncate text-[11px] text-ink3">{r.name}</div>
              </td>
              <td className="num px-2 py-2 text-right text-ink2">{fmtRp(r.price)}</td>
              <td className={`num px-4 py-2 text-right font-medium ${metricClass?.(r) ?? ""}`}>
                {metric(r)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
