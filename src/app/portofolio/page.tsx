"use client";

import { Button, Card, CardHead, EmptyState, Field, Input, Notice, Select, Skeleton, Stat } from "@/components/ui";
import { fetchScreener, supabaseConfigured } from "@/lib/api";
import { dirClass, fmtDateTime, fmtNum, fmtPct, fmtRp, fmtRpCompact } from "@/lib/format";
import type { PortfolioRow, ScreenerRow, TradeRow } from "@/lib/types";
import { getSupabase } from "@/lib/supabase/client";
import { Plus, RefreshCw, Trash2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

type Position = {
  symbol: string;
  qty: number;
  avgCost: number;
  lastPrice: number;
  value: number;
  pnl: number;
  pnlPct: number;
};

export default function PortfolioPage() {
  const configured = supabaseConfigured();
  const [ready, setReady] = useState(false);
  const [loggedIn, setLoggedIn] = useState(false);
  const [portfolios, setPortfolios] = useState<PortfolioRow[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [trades, setTrades] = useState<TradeRow[]>([]);
  const [rows, setRows] = useState<ScreenerRow[] | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // form portofolio baru
  const [newName, setNewName] = useState("");
  const [newCash, setNewCash] = useState("100000000");

  // form transaksi
  const [tSymbol, setTSymbol] = useState("");
  const [tSide, setTSide] = useState<"buy" | "sell">("buy");
  const [tQty, setTQty] = useState("100");
  const [tPrice, setTPrice] = useState("");
  const [livePrice, setLivePrice] = useState<number | null>(null);

  const active = portfolios.find((p) => p.id === activeId) ?? null;

  const priceOf = useCallback(
    (sym: string): number => {
      const r = rows?.find((x) => x.symbol === sym);
      return r?.price ?? 0;
    },
    [rows],
  );

  const loadAll = useCallback(async () => {
    const supabase = getSupabase();
    const { data } = await supabase.auth.getUser();
    setLoggedIn(!!data.user);
    if (!data.user) {
      setReady(true);
      return;
    }
    const { data: pf } = await supabase
      .from("portfolios")
      .select("*")
      .order("created_at", { ascending: true });
    const list = (pf as PortfolioRow[]) ?? [];
    setPortfolios(list);
    setActiveId((cur) => cur ?? list[0]?.id ?? null);
    if (list[0]) {
      const { data: tr } = await supabase
        .from("trades")
        .select("*")
        .eq("portfolio_id", list[0].id)
        .order("traded_at", { ascending: false });
      setTrades((tr as TradeRow[]) ?? []);
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!configured) return;
    loadAll();
    fetchScreener().then(setRows).catch(() => {});
  }, [configured, loadAll]);

  useEffect(() => {
    if (activeId) loadTrades(activeId);
    async function noop() {}
  }, [activeId]);

  async function loadTrades(pid: string) {
    const { data } = await getSupabase()
      .from("trades")
      .select("*")
      .eq("portfolio_id", pid)
      .order("traded_at", { ascending: false });
    setTrades((data as TradeRow[]) ?? []);
  }

  async function createPortfolio() {
    if (!newName.trim()) {
      setMsg("Beri nama portofolio dulu.");
      return;
    }
    setBusy(true);
    const { error } = await getSupabase().from("portfolios").insert({
      name: newName.trim(),
      initial_cash: parseFloat(newCash) || 100_000_000,
      cash: parseFloat(newCash) || 100_000_000,
    });
    setBusy(false);
    if (error) {
      setMsg(`Gagal: ${error.message}`);
      return;
    }
    setNewName("");
    setMsg(null);
    loadAll();
  }

  async function deletePortfolio(id: string) {
    if (!confirm("Hapus portofolio ini beserta seluruh transaksinya?")) return;
    await getSupabase().from("portfolios").delete().eq("id", id);
    setActiveId(null);
    setTrades([]);
    loadAll();
  }

  // live quote untuk simbol yang sedang ditradingkan
  useEffect(() => {
    if (!tSymbol.trim()) {
      setLivePrice(null);
      return;
    }
    const sym = tSymbol.trim().toUpperCase();
    const fallback = priceOf(sym);
    setTPrice((p) => p || (fallback ? String(fallback) : ""));
    let alive = true;
    fetch(`/api/quote?symbols=${encodeURIComponent(sym)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        const px = j?.quotes?.[sym]?.price;
        if (alive && px) {
          setLivePrice(px);
          setTPrice(String(px));
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [tSymbol, priceOf]);

  const positions: Position[] = useMemo(() => {
    const map = new Map<string, { qty: number; cost: number }>();
    for (const t of [...trades].reverse()) {
      const cur = map.get(t.symbol) ?? { qty: 0, cost: 0 };
      if (t.side === "buy") {
        cur.qty += Number(t.quantity);
        cur.cost += Number(t.quantity) * Number(t.price) + Number(t.fee);
      } else {
        const soldQty = Math.min(Number(t.quantity), cur.qty);
        if (cur.qty > 0) cur.cost *= (cur.qty - soldQty) / cur.qty;
        cur.qty -= soldQty;
      }
      map.set(t.symbol, cur);
    }
    const out: Position[] = [];
    for (const [sym, v] of map) {
      if (v.qty <= 0) continue;
      const live = sym === tSymbol.trim().toUpperCase() && livePrice ? livePrice : null;
      const px = live ?? priceOf(sym);
      const value = v.qty * px;
      const pnl = value - v.cost;
      out.push({
        symbol: sym,
        qty: v.qty,
        avgCost: v.cost / v.qty,
        lastPrice: px,
        value,
        pnl,
        pnlPct: v.cost > 0 ? pnl / v.cost : 0,
      });
    }
    return out.sort((a, b) => b.value - a.value);
  }, [trades, priceOf, tSymbol, livePrice]);

  const invested = positions.reduce((a, p) => a + p.value, 0);
  const totalEquity = (active?.cash ?? 0) + invested;
  const totalPnl = active ? totalEquity - active.initial_cash : 0;

  async function placeOrder() {
    if (!active) return;
    const sym = tSymbol.trim().toUpperCase();
    const qty = parseFloat(tQty);
    const price = parseFloat(tPrice);
    if (!sym || !qty || !price) {
      setMsg("Lengkapi simbol, jumlah lembar, dan harga.");
      return;
    }
    setBusy(true);
    setMsg(null);
    const { data, error } = await getSupabase().rpc("place_trade", {
      p_portfolio_id: active.id,
      p_symbol: sym,
      p_side: tSide,
      p_quantity: qty,
      p_price: price,
      p_fee_pct: tSide === "buy" ? 0.15 : 0.25,
    });
    setBusy(false);
    if (error) {
      setMsg(`Gagal: ${error.message}`);
      return;
    }
    const res = data as { ok: boolean; error?: string; cash?: number; need?: number; held?: number };
    if (!res.ok) {
      if (res.error === "KAS_TIDAK_CUKUP") {
        setMsg(`Kas tidak cukup. Butuh ± Rp ${fmtNum(res.need ?? 0, 0)}, tersedia Rp ${fmtNum(res.cash ?? 0, 0)}.`);
      } else if (res.error === "LOT_TIDAK_CUKUP") {
        setMsg(`Lot ${sym} tidak cukup. Anda memegang ${fmtNum(res.held ?? 0, 0)} lembar.`);
      } else {
        setMsg(`Gagal: ${res.error}`);
      }
      return;
    }
    setMsg(
      `${tSide === "buy" ? "Pembelian" : "Penjualan"} ${sym} ${fmtNum(qty, 0)} lembar @ ${fmtRp(price)} berhasil. Sisa kas: ${fmtRp(res.cash ?? 0)}.`,
    );
    await loadAll();
    await loadTrades(active.id);
  }

  if (!configured) {
    return (
      <Notice tone="info">
        <b>Mode demo.</b> Paper trading butuh Supabase + login Google agar portofolio tersimpan,
        dan belum tersedia sebelum konfigurasi. Fitur lain (dashboard, screener, detail saham,
        backtest) bisa dicoba penuh dengan data sintetis.
      </Notice>
    );
  }
  if (!ready) return <Skeleton className="h-72" />;

  if (!loggedIn) {
    return (
      <Card className="mx-auto max-w-lg">
        <EmptyState
          title="Portofolio simulasi butuh login"
          hint="Masuk dengan Google untuk membuat portofolio virtual, mencatat transaksi beli/jual, dan melacak PnL tanpa uang nyata."
          action={
            <Link href="/login" className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-zinc-950 hover:brightness-110">
              Masuk dengan Google
            </Link>
          }
        />
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Portofolio Simulasi</h1>
          <p className="mt-1 text-sm text-ink2">
            Trading virtual dengan harga pasar terkini, eksekusi tervalidasi server (kas &amp; lot).
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => { loadAll(); if (activeId) loadTrades(activeId); }}>
          <RefreshCw className="h-3.5 w-3.5" /> Segarkan
        </Button>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
        <div className="space-y-4">
          <Card>
            <CardHead
              title={
                portfolios.length > 0 ? (
                  <Select
                    value={activeId ?? ""}
                    onChange={(e) => setActiveId(e.target.value)}
                    className="w-56"
                  >
                    {portfolios.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </Select>
                ) : (
                  "Portofolio"
                )
              }
              right={
                active ? (
                  <Button variant="danger" size="sm" onClick={() => deletePortfolio(active.id)}>
                    <Trash2 className="h-3.5 w-3.5" /> Hapus
                  </Button>
                ) : undefined
              }
            />
            {active ? (
              <div className="p-5">
                <div className="grid gap-5 sm:grid-cols-4">
                  <Stat label="Total Ekuitas" value={fmtRp(totalEquity)} />
                  <Stat
                    label="PnL Total"
                    value={fmtRp(totalPnl)}
                    sub={fmtPct((totalPnl / active.initial_cash) * 100)}
                    valueClass={dirClass(totalPnl)}
                  />
                  <Stat label="Kas" value={fmtRp(active.cash)} />
                  <Stat label="Nilai Saham" value={fmtRp(invested)} sub={`${positions.length} posisi`} />
                </div>
              </div>
            ) : (
              <EmptyState
                title="Belum ada portofolio"
                hint="Buat portofolio virtual pertama Anda di panel kanan."
              />
            )}
          </Card>

          {positions.length > 0 ? (
            <Card>
              <CardHead title="Posisi" sub="harga terakhir dari snapshot / live quote" />
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-sm">
                  <thead>
                    <tr className="border-b border-line text-[11px] uppercase tracking-wide text-ink3">
                      <th className="px-4 py-2 text-left">Saham</th>
                      <th className="px-4 py-2 text-right">Lembar</th>
                      <th className="px-4 py-2 text-right">Harga Avg</th>
                      <th className="px-4 py-2 text-right">Harga Kini</th>
                      <th className="px-4 py-2 text-right">Nilai</th>
                      <th className="px-4 py-2 text-right">PnL</th>
                    </tr>
                  </thead>
                  <tbody className="num">
                    {positions.map((p) => (
                      <tr key={p.symbol} className="border-b border-line/50">
                        <td className="px-4 py-2 font-semibold">
                          <Link href={`/stock/${p.symbol}`} className="hover:text-accent">
                            {p.symbol}
                          </Link>
                        </td>
                        <td className="px-4 py-2 text-right">{fmtNum(p.qty, 0)}</td>
                        <td className="px-4 py-2 text-right text-ink2">{fmtRp(p.avgCost)}</td>
                        <td className="px-4 py-2 text-right">{fmtRp(p.lastPrice)}</td>
                        <td className="px-4 py-2 text-right">{fmtRpCompact(p.value)}</td>
                        <td className={`px-4 py-2 text-right ${dirClass(p.pnl)}`}>
                          {fmtRpCompact(p.pnl)}
                          <span className="ml-1 text-xs">({fmtPct(p.pnlPct * 100, 1)})</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          ) : null}

          <Card>
            <CardHead title="Riwayat Transaksi" sub={`${trades.length} transaksi`} />
              {trades.length === 0 ? (
                <div className="px-4 py-6 text-xs text-ink3">Belum ada transaksi.</div>
              ) : (
                <div className="max-h-96 overflow-y-auto">
                  <table className="w-full text-sm">
                    <tbody className="num">
                      {trades.map((t) => (
                        <tr key={t.id} className="border-b border-line/50">
                          <td className="px-4 py-2 text-xs text-ink3">{fmtDateTime(t.traded_at)}</td>
                          <td className="px-2 py-2">
                            <span className={`rounded border px-1.5 py-0.5 text-[11px] font-medium ${t.side === "buy" ? "border-up2 text-up" : "border-down2 text-down"}`}>
                              {t.side === "buy" ? "BELI" : "JUAL"}
                            </span>
                          </td>
                          <td className="px-2 py-2 font-semibold">{t.symbol}</td>
                          <td className="px-2 py-2 text-right">{fmtNum(Number(t.quantity), 0)} lbr</td>
                          <td className="px-2 py-2 text-right">@ {fmtRp(Number(t.price))}</td>
                          <td className="px-2 py-2 text-right text-ink2">{fmtRpCompact(Number(t.quantity) * Number(t.price))}</td>
                          <td className="px-4 py-2 text-right text-xs text-ink3">fee {fmtRpCompact(Number(t.fee))}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHead title="Eksekusi Order" sub="fee otomatis: beli 0,15% · jual 0,25%" />
            <div className="space-y-3 p-4">
              <Field label="Saham">
                <Input
                  list="pf-symbols"
                  value={tSymbol}
                  onChange={(e) => setTSymbol(e.target.value.toUpperCase())}
                  placeholder="mis. BBCA"
                />
                <datalist id="pf-symbols">
                  {(rows ?? []).slice(0, 400).map((r) => (
                    <option key={r.symbol} value={r.symbol}>
                      {r.name}
                    </option>
                  ))}
                </datalist>
              </Field>
              <div className="grid grid-cols-3 gap-2">
                <Field label="Aksi">
                  <Select value={tSide} onChange={(e) => setTSide(e.target.value as "buy" | "sell")}>
                    <option value="buy">Beli</option>
                    <option value="sell">Jual</option>
                  </Select>
                </Field>
                <Field label="Lembar">
                  <Input inputMode="numeric" value={tQty} onChange={(e) => setTQty(e.target.value)} />
                </Field>
                <Field label="Harga (Rp)">
                  <Input inputMode="numeric" value={tPrice} onChange={(e) => setTPrice(e.target.value)} />
                </Field>
              </div>
              <div className="flex items-center justify-between text-[11px] text-ink3">
                <span>
                  {livePrice ? `live: ${fmtRp(livePrice)}` : "harga dari snapshot terakhir"}
                </span>
                <span className="num">
                  nominal ± {fmtRpCompact((parseFloat(tQty) || 0) * (parseFloat(tPrice) || 0))}
                </span>
              </div>
              <div className="flex gap-1">
                {[100, 500, 1000, 5000].map((lot) => (
                  <Button key={lot} size="sm" variant="ghost" onClick={() => setTQty(String(lot))}>
                    {lot} lbr
                  </Button>
                ))}
              </div>
              <Button variant="primary" className="w-full" onClick={placeOrder} disabled={!active || busy}>
                <Plus className="h-4 w-4" /> {tSide === "buy" ? "Beli" : "Jual"} Sekarang
              </Button>
              {msg ? <Notice tone={msg.startsWith("Gagal") || msg.includes("cukup") ? "error" : "info"}>{msg}</Notice> : null}
            </div>
          </Card>

          <Card>
            <CardHead title="Portofolio Baru" />
            <div className="space-y-3 p-4">
              <Field label="Nama">
                <Input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="mis. Strategi Value" />
              </Field>
              <Field label="Modal awal (Rp)">
                <Input inputMode="numeric" value={newCash} onChange={(e) => setNewCash(e.target.value)} />
              </Field>
              <Button variant="outline" className="w-full" onClick={createPortfolio} disabled={busy}>
                <Plus className="h-4 w-4" /> Buat Portofolio
              </Button>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
