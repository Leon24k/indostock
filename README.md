<div align="center">

# indo-stock

**Riset & backtest saham Indonesia** — screener fundamental, backtest strategi point-in-time,
dan simulasi trading untuk seluruh emiten IDX.

[![Ingest data IDX](https://github.com/Leon24k/indostock/actions/workflows/ingest.yml/badge.svg)](https://github.com/Leon24k/indostock/actions/workflows/ingest.yml)
[![Next.js 15](https://img.shields.io/badge/Next.js_15-000000?style=flat-square&logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS_4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![Supabase](https://img.shields.io/badge/Supabase-3FCF8E?style=flat-square&logo=supabase&logoColor=black)](https://supabase.com)
[![Lisensi: MIT](https://img.shields.io/badge/Lisensi-MIT-22c55e?style=flat-square)](LICENSE)

</div>

---

![Dashboard](docs/img/dashboard.png)

## Tentang

indo-stock adalah platform riset pasar modal Indonesia yang berjalan di atas infrastruktur
gratis tanpa server yang perlu dikelola: aplikasi di **Vercel**, data & autentikasi di
**Supabase**, dan pipeline data terotomasi via **GitHub Actions**. Perhitungan backtest
berat dijalankan langsung di browser pengguna — tanpa biaya komputasi server, tanpa batas
waktu eksekusi.

Data pasar digerakkan oleh [fzn0x/idx](https://github.com/fzn0x/idx) (Yahoo Finance, MSN
Money, idx.co.id) dengan fallback provider otomatis.

## Fitur

| Fitur | Keterangan |
|---|---|
| **Screener fundamental** | ±950 emiten — PER, PBV, ROE, ROA, DER, dividend yield, payout ratio, margin, pertumbuhan pendapatan, PEG, kapitalisasi, sektor. Sortir, filter rentang, ekspor CSV |
| **Detail saham** | Chart candlestick + volume, 16+ rasio fundamental, laporan keuangan kuartalan & tahunan (laba rugi, neraca, arus kas), riwayat dividen, watchlist |
| **Backtest strategi** ⭐ | Dua mode — *saham tunggal* (MA cross, RSI, MACD, breakout, buy & hold) dan *rotasi portofolio* fundamental dengan rebalancing periodik |
| **Simulasi trading** | Portofolio virtual dengan validasi server-side yang atomik (kas & lot), fee broker otomatis, PnL live, riwayat transaksi |
| **Akun pengguna** | Login Google (Supabase Auth), data portofolio privat per user via Row Level Security |
| **Mode demo** | Tanpa konfigurasi apa pun, aplikasi otomatis berjalan dengan dataset sintetis untuk pratinjau |

## Backtest Engine

Dibangun dari nol di TypeScript, berjalan sepenuhnya di browser, dengan unit test untuk
komponen kritis (indikator, kalkulasi fundamental, simulasi portofolio, metrik).

- **Fundamental point-in-time** — rasio dihitung ulang pada setiap tanggal rebalancing dan
  hanya memakai laporan keuangan yang telah dipublikasikan (lag 60 hari) → **tanpa lookahead bias**
- **Realisme pasar Indonesia** — lot 100 lembar, komisi broker + slippage per sisi, benchmark IHSG
- **Total return** — dihitung dari harga yang disesuaikan split & dividen
- **Metrik lengkap** — CAGR, Sharpe, Sortino, Calmar, max drawdown + durasi, win rate,
  profit factor, exposure, turnover, heatmap return bulanan, kurva ekuitas vs benchmark
- **Riwayat transaksi** — setiap buy/sell simulated tercatat beserta alasannya

![Backtest](docs/img/backtest.png)

## Galeri

| Screener | Detail Saham |
|:---:|:---:|
| ![Screener](docs/img/screener.png) | ![Detail saham](docs/img/stock-detail.png) |

## Arsitektur

```
  GitHub Actions (cron)                     Vercel (hobby)
 ┌───────────────────────────┐          ┌────────────────────────────┐
 │ binary idx (fzn0x/idx)    │          │ Next.js — app + /api/*     │
 │ quotes · history · lapkeu │  upsert  │ screener · backtest ·      │
 │ dividen · indeks          │ ───────► │ portofolio                 │
 └───────────────────────────┘          │ backtest engine (browser)  │
                                        └─────────────┬──────────────┘
                                                      │
                                        Supabase (free tier)
                                        ├─ Auth — Google OAuth
                                        └─ Postgres — harga historis, lapkeu,
                                           dividen, portofolio user (RLS)
```

| Layer | Teknologi |
|---|---|
| Frontend & API | Next.js 15 (App Router), React 19, Tailwind CSS 4 |
| Chart | lightweight-charts |
| Database & Auth | Supabase (Postgres + RLS + Auth Google) |
| Pipeline data | Node + binary Rust [fzn0x/idx](https://github.com/fzn0x/idx), GitHub Actions |
| Engine backtest | TypeScript murni, client-side — `src/engine/` |

## Memulai

Prasyarat: Node.js 20+ dan project Supabase (free tier). Binary data `idx` otomatis
terunduh saat `npm install`.

```bash
npm install
cp .env.example .env.local        # isi kredensial dari Supabase → Settings → API
```

Jalankan [`supabase/schema.sql`](supabase/schema.sql) di SQL Editor Supabase, lalu isi data:

```bash
npm run ingest:quotes        # snapshot harga ±950 emiten
npm run ingest:indexes       # benchmark IHSG & LQ45
npm run ingest:history       # OHLCV historis (inkremental, backfill awal ±60 menit)
npm run ingest:fundamentals  # snapshot fundamental per emiten
npm run ingest:financials    # laporan keuangan kuartalan & tahunan
npm run ingest:dividends     # riwayat dividen
```

Semua perintah bersifat idempotent — aman dijalankan ulang (misal setelah kena rate limit
provider). Backtest engine punya unit test: `npm run test:engine`.

```bash
npm run dev                   # http://localhost:3000
```

## Otomasi Data

Workflow [`ingest.yml`](.github/workflows/ingest.yml) berjalan otomatis di branch default
(setelah secrets `SUPABASE_URL` & `SUPABASE_SERVICE_ROLE_KEY` diisi):

| Jadwal | Job |
|---|---|
| Senin–Jumat, 16.30 WIB | Harga harian, indeks, historis inkremental |
| Sabtu, 17.00 WIB | Fundamental, laporan keuangan, dividen |
| Manual | Actions → *Ingest data IDX* → Run workflow (`daily` / `weekly` / `all`) |

## Deploy

Import repo ke Vercel, set environment variable `NEXT_PUBLIC_SUPABASE_URL` dan
`NEXT_PUBLIC_SUPABASE_ANON_KEY` (tanpa `service_role` — key itu hanya untuk pipeline),
deploy. Setiap push ke `main` otomatis ter-deploy. Tambahkan domain produksi ke Redirect
URLs Supabase.

## Metodologi & Batasan

- Sinyal saham tunggal dieksekusi pada penutupan bar berikutnya (bukan bar yang sama);
  rotasi portofolio rebalancing pada penutupan hari pertama tiap periode.
- Rasio fundamental dari laporan kuartalan (TTM 4 kuartal) dengan lag publikasi 60 hari.
- Batasan yang diakui dan ditampilkan di UI: universe berbasis listing saat ini
  (survivorship bias), riwayat kuartalan provider ±4–5 tahun, eksekusi pada harga penutupan.
- Data berasal dari pihak ketiga (Yahoo Finance/MSN/IDX) — untuk riset dan edukasi,
  bukan nasihat investasi. Backtest tidak menjamin performa masa depan.

## Struktur Proyek

```
src/
├─ app/          halaman (dashboard, screener, saham, backtest, portofolio)
├─ components/   UI primitif, chart, navigasi
├─ engine/       backtest engine — indikator, fundamental point-in-time, simulasi, metrik
└─ lib/          klien Supabase, REST, tipe, format
ingest/          pipeline data (memanggil binary idx)
supabase/        skema database (DDL + RLS + RPC)
.github/         workflow otomasi data
scripts/         unit test engine
```

## Lisensi

[MIT](LICENSE) © 2026 Leon24k
