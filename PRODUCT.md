# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Delegated by user: "stack nya bebas" (bebas memilih), deploy wajib gratis di Vercel.
Terpilih: Next.js (App Router) + TypeScript + Tailwind v4, Supabase free (Postgres + Google OAuth),
binary Rust `fzn0x/idx` dipanggil Node script di GitHub Actions untuk ingestion data.
Backtest engine TypeScript berjalan client-side (tanpa biaya server).

## Users

[ASUMSI dari brief] Investor ritel Indonesia aktif di bursa IDX (Bahasa Indonesia), yang ingin:
(1) memindai saham berdasarkan fundamental (PER, PBV, ROE, payout, dll.), (2) menguji strategi
trading/rotasi portofolio secara historis — fokus utama produk, (3) melatih eksekusi lewat
simulasi trading tanpa uang nyata. Mengakses dari desktop saat riset, kadang mobile.

## Product Purpose

Web riset saham Indonesia: screening fundamental + backtest strategi (harga historis & laporan
keuangan seluruh emiten IDX) + paper trading. Sukses = pengguna bisa menjawab "apakah strategi
ini menguntungkan secara historis, dengan biaya & tanpa lookahead bias?" dalam beberapa menit,
lalu mencobanya di portofolio simulasi.

## Positioning

Backtest strategi fundamental point-in-time (laporan keuangan per kuartal dengan lag publikasi)
untuk pasar Indonesia — hal yang tidak dimiliki screener/simulator generik. Data digerakkan oleh
`fzn0x/idx` (Yahoo/MSN/IDX) lewat otomasi GitHub Actions.

## Operating Context

- Jam riset: malam/akhir pekan setelah bursa tutup; data harian (bukan realtime tick).
- Istilah lokal: IHSG, lapkeu, lot (100 lembar), bandar tidak dipakai di UI v1.
- Sumber data pribadi/non-komersial (ToS Yahoo) — untuk riset pribadi, bukan sinyal jual-beli.

## Capabilities and Constraints

- Screener: filter PER/PBV/ROE/DER/divyield/payout/sektor/kapitalisasi, ~950 emiten.
- Backtest: (a) strategi saham tunggal (MA cross, RSI, MACD, breakout, buy&hold);
  (b) rotasi portofolio N-saham dengan filter fundamental point-in-time + rebalancing
  mingguan/bulanan/kuartalan, biaya komisi+slippage, lot 100; benchmark IHSG.
- Paper trading: portofolio virtual, eksekusi RPC atomik, fee broker default 0,15%/0,25%.
- Auth Google via Supabase; data pasar publik (bisa tanpa login), portofolio private.
- Batasan yang diakui di UI: survivorship bias (universe dari listing saat ini),
  keterbatasan riwayat kuartalan Yahoo (~4-5 tahun), eksekusi pakai harga penutupan.

## Brand Commitments

Tidak ada aset brand; nama kerja "indo-stock". [ASUMSI] Bahasa UI: Indonesia.

## Evidence on Hand

Data riil terverifikasi lewat CLI `idx` (quote/history/financials/fundamental/dividends BBCA).
Tidak ada konten marketing; halaman murni fungsional.

## Product Principles

1. Kejujuran metodologis di atas keindahan angka: bias dan asumsi backtest dinyatakan eksplisit.
2. Data padat & cepat dibaca: angka tabular, warna hanya untuk arah pasar dan aksi.
3. Fokus produk = backtest; fitur lain mendukung alur: scan → uji → simulasi.
4. Biaya nol: semua komputasi berat di browser atau GitHub Actions.

## Accessibility & Inclusion

[BELUM DITETAPKAN] Kontras warna minimum 4.5:1 dijaga; navigasi keyboard didukung.
