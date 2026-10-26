"use client";

import { Button, Card, EmptyState, Input, Notice, Select, Skeleton, Spinner } from "@/components/ui";
import { fetchScreener, supabaseConfigured } from "@/lib/api";
import { dirClass, fmtNum, fmtPct, fmtRp } from "@/lib/format";
import type { ScreenerRow } from "@/lib/types";
import { ArrowDown, ArrowUp, Download, Search } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

type NumFilter = { min: string; max: string };

const NUM_FILTERS: { key: keyof ScreenerRow; label: string }[] = [
  { key: "pe_trailing", label: "PER" },
  { key: "price_to_book", label: "PBV" },
  { key: "roe_pct", label: "ROE %" },
  { key: "debt_to_equity", label: "DER" },
  { key: "dividend_yield_pct", label: "Div Yield %" },
  { key: "payout_ratio_pct", label: "Payout %" },
  { key: "net_margin_pct", label: "Margin Bersih %" },
  { key: "revenue_growth_pct", label: "Pertumb. Pendapatan %" },
  { key: "market_cap", label: "Kapitalisasi (Rp)" },
];

type SortKey = keyof ScreenerRow;

export default function ScreenerPage() {
  const [rows, setRows] = useState<ScreenerRow[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [sector, setSector] = useState("");
  const [onlyPositivePer, setOnlyPositivePer] = useState(true);
  const [filters, setFilters] = useState<Record<string, NumFilter>>({});
  const [sortKey, setSortKey] = useState<SortKey>("market_cap");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(0);
  const perPage = 50;

  useEffect(() => {
    if (!supabaseConfigured()) return;
    fetchScreener()
      .then(setRows)
      .catch((e) => setErr(String(e.message ?? e)));
  }, []);

  const sectors = useMemo(
    () =>
      rows
        ? [...new Set(rows.map((r) => r.sector).filter((s): s is string => !!s))].sort()
        : [],
    [rows],
  );

  const filtered = useMemo(() => {
    if (!rows) return [];
    let out = rows.filter((r) => r.sector !== "INDEX");
    if (q.trim()) {
      const needle = q.trim().toLowerCase();
      out = out.filter(
        (r) =>
          r.symbol.toLowerCase().includes(needle) ||
          r.name.toLowerCase().includes(needle),
      );
    }
    if (sector) out = out.filter((r) => r.sector === sector);
    if (onlyPositivePer) out = out.filter((r) => r.pe_trailing == null || r.pe_trailing > 0);
    for (const [key, f] of Object.entries(filters)) {
      const min = parseFloat(f.min);
      const max = parseFloat(f.max);
      if (!isNaN(min)) out = out.filter((r) => (r[key as SortKey] as number | null) != null && (r[key as SortKey] as number) >= min);
      if (!isNaN(max)) out = out.filter((r) => (r[key as SortKey] as number | null) != null && (r[key as SortKey] as number) <= max);
    }
    const dir = sortDir === "asc" ? 1 : -1;
    return [...out].sort((a, b) => {
      const av = a[sortKey] as number | string | null;
      const bv = b[sortKey] as number | string | null;
      if (av == null) return 1;
      if (bv == null) return -1;
      if (typeof av === "string" || typeof bv === "string") return String(av).localeCompare(String(bv)) * dir;
      return (av - bv) * dir;
    });
  }, [rows, q, sector, onlyPositivePer, filters, sortKey, sortDir]);

  const pageRows = filtered.slice(page * perPage, (page + 1) * perPage);
  const pages = Math.max(1, Math.ceil(filtered.length / perPage));

  function setNumFilter(key: string, side: "min" | "max", value: string) {
    setFilters((f) => ({ ...f, [key]: { ...f[key], [side]: value } }));
    setPage(0);
  }

  function toggleSort(key: SortKey) {
    if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortKey(key);
      setSortDir("desc");
    }
  }

  function exportCsv() {
    const cols: (keyof ScreenerRow)[] = [
      "symbol", "name", "sector", "price", "change_pct", "volume", "market_cap",
      "pe_trailing", "price_to_book", "roe_pct", "debt_to_equity",
      "dividend_yield_pct", "payout_ratio_pct", "net_margin_pct", "revenue_growth_pct",
    ];
    const head = cols.join(",");
    const body = filtered
      .map((r) => cols.map((c) => JSON.stringify(r[c] ?? "")).join(","))
      .join("\n");
    const blob = new Blob([head + "\n" + body], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `screener-indostock-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const Th = ({ k, children, right }: { k?: SortKey; children: React.ReactNode; right?: boolean }) => (
    <th
      onClick={k ? () => toggleSort(k) : undefined}
      className={`whitespace-nowrap px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-ink3 ${right ? "text-right" : "text-left"} ${k ? "cursor-pointer hover:text-ink" : ""}`}
    >
      <span className="inline-flex items-center gap-1">
        {children}
        {sortKey === k ? (
          sortDir === "asc" ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />
        ) : null}
      </span>
    </th>
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Screener Fundamental</h1>
          <p className="mt-1 text-sm text-ink2">
            {rows ? `${filtered.length} dari ${rows.length} emiten` : "Memuat data…"} · snapshot
            terakhir dari ingestion
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={exportCsv} disabled={!filtered.length}>
            <Download className="h-3.5 w-3.5" /> CSV
          </Button>
        </div>
      </div>

      {err ? <Notice tone="error">Gagal memuat: {err}</Notice> : null}

      <Card className="p-4">
        <div className="grid gap-3 md:grid-cols-4">
          <div className="md:col-span-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-ink3" />
              <Input
                placeholder="Cari kode / nama emiten…"
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setPage(0);
                }}
                className="pl-8"
              />
            </div>
          </div>
          <Select
            value={sector}
            onChange={(e) => {
              setSector(e.target.value);
              setPage(0);
            }}
          >
            <option value="">Semua sektor</option>
            {sectors.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </Select>
          <label className="flex items-center gap-2 text-xs text-ink2">
            <input
              type="checkbox"
              checked={onlyPositivePer}
              onChange={(e) => {
                setOnlyPositivePer(e.target.checked);
                setPage(0);
              }}
              className="h-4 w-4 accent-amber-400"
            />
            Sembunyikan PER negatif
          </label>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-9">
          {NUM_FILTERS.map((f) => (
            <div key={String(f.key)}>
              <div className="mb-1 text-[11px] font-medium text-ink2">{f.label}</div>
              <div className="flex gap-1">
                <Input
                  placeholder="min"
                  inputMode="decimal"
                  value={filters[String(f.key)]?.min ?? ""}
                  onChange={(e) => setNumFilter(String(f.key), "min", e.target.value)}
                  className="px-1.5 py-1 text-xs"
                />
                <Input
                  placeholder="maks"
                  inputMode="decimal"
                  value={filters[String(f.key)]?.max ?? ""}
                  onChange={(e) => setNumFilter(String(f.key), "max", e.target.value)}
                  className="px-1.5 py-1 text-xs"
                />
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card className="overflow-hidden">
        {rows === null && !err ? (
          <div className="p-4">
            <Skeleton className="h-96" />
            <Spinner label="Memuat data emiten…" />
          </div>
        ) : rows && rows.length === 0 ? (
          <EmptyState
            title="Belum ada data screener"
            hint="Jalankan `npm run ingest:quotes` untuk mengisi snapshot harga & fundamental (lihat README)."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1100px] text-sm">
              <thead className="sticky top-14 z-10 bg-panel">
                <tr className="border-b border-line">
                  <Th k="symbol">Kode</Th>
                  <Th k="name">Nama</Th>
                  <Th k="sector">Sektor</Th>
                  <Th k="price" right>Harga</Th>
                  <Th k="change_pct" right>Chg%</Th>
                  <Th k="pe_trailing" right>PER</Th>
                  <Th k="price_to_book" right>PBV</Th>
                  <Th k="roe_pct" right>ROE%</Th>
                  <Th k="debt_to_equity" right>DER</Th>
                  <Th k="dividend_yield_pct" right>DivY%</Th>
                  <Th k="payout_ratio_pct" right>Payout%</Th>
                  <Th k="revenue_growth_pct" right>Pend.%</Th>
                  <Th k="market_cap" right>Kapitalisasi</Th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((r) => (
                  <tr key={r.symbol} className="border-b border-line/50 hover:bg-panel2">
                    <td className="px-3 py-2 font-semibold">
                      <Link href={`/stock/${r.symbol}`} className="text-ink hover:text-accent">
                        {r.symbol}
                      </Link>
                    </td>
                    <td className="max-w-56 truncate px-3 py-2 text-ink2">{r.name}</td>
                    <td className="max-w-36 truncate px-3 py-2 text-ink3">{r.sector ?? "-"}</td>
                    <td className="num px-3 py-2 text-right">{fmtRp(r.price)}</td>
                    <td className={`num px-3 py-2 text-right ${dirClass(r.change_pct)}`}>
                      {fmtPct(r.change_pct)}
                    </td>
                    <td className="num px-3 py-2 text-right">{fmtNum(r.pe_trailing)}</td>
                    <td className="num px-3 py-2 text-right">{fmtNum(r.price_to_book)}</td>
                    <td className="num px-3 py-2 text-right">{fmtNum(r.roe_pct, 1)}</td>
                    <td className="num px-3 py-2 text-right">{fmtNum(r.debt_to_equity)}</td>
                    <td className="num px-3 py-2 text-right">{fmtNum(r.dividend_yield_pct, 1)}</td>
                    <td className="num px-3 py-2 text-right">{fmtNum(r.payout_ratio_pct, 1)}</td>
                    <td className={`num px-3 py-2 text-right ${dirClass(r.revenue_growth_pct)}`}>
                      {fmtNum(r.revenue_growth_pct, 1)}
                    </td>
                    <td className="num px-3 py-2 text-right text-ink2">
                      {r.market_cap ? `${fmtNum(r.market_cap / 1e12, 1)} T` : "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {rows && rows.length > 0 ? (
          <div className="flex items-center justify-between border-t border-line px-4 py-3 text-xs text-ink2">
            <span>
              Halaman {page + 1} / {pages}
            </span>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
                Sebelumnya
              </Button>
              <Button size="sm" variant="outline" disabled={page >= pages - 1} onClick={() => setPage((p) => p + 1)}>
                Berikutnya
              </Button>
            </div>
          </div>
        ) : null}
      </Card>
    </div>
  );
}
