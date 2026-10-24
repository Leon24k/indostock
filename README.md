# indo-stock — Riset & Backtest Saham Indonesia

Web app riset pasar modal Indonesia: **screener fundamental seluruh emiten IDX (~950)**,
**backtest strategi** (fokus utama — saham tunggal & rotasi portofolio fundamental
point-in-time), **simulasi trading (paper trading)**, dengan login Google dan biaya nol.

Data digerakkan oleh [fzn0x/idx](https://github.com/fzn0x/idx) (binary Rust; Yahoo Finance /
MSN / idx.co.id) — dijalankan otomatis oleh GitHub Actions. Alternatif CLI dengan fungsi
serupa: [0xrsydn/idx-cli](https://github.com/0xrsydn/idx-cli).

## Fitur

| Halaman | Isi |
|---|---|
| **Dashboard** | Quote IHSG (live), lebar pasar (naik/turun), top gainers/losers/teraktif, status data |
| **Screener** | Filter PER, PBV, ROE, DER, div yield, payout ratio, margin, pertumbuhan pendapatan, kapitalisasi, sektor — semua emiten, export CSV |
| **Detail saham** | Chart candlestick + volume, rasio fundamental lengkap, lapkeu kuartalan/tahunan, riwayat dividen, watchlist |
| **Backtest** ⭐ | (1) Saham tunggal: MA cross, RSI, MACD, breakout, buy&hold. (2) Rotasi portofolio: filter fundamental dinilai ulang tiap rebalancing **tanpa lookahead bias** (lapkeu masuk hitungan hanya setelah lag publikasi 60 hari), ranking (PER÷ROE, ROE, momentum, dll), top-N saham, rebalancing mingguan/bulanan/kuartalan, lot 100 lembar, komisi+slippage, benchmark IHSG. Metrik: CAGR, Sharpe, Sortino, max drawdown, win rate, profit factor, return bulanan, turnover |
| **Portofolio** | Paper trading: portofolio virtual, eksekusi beli/jual divalidasi server (RPC atomik — kas & lot dicek), PnL real-time, riwayat transaksi |

Backtest engine berjalan **sepenuhnya di browser** (TypeScript) — tanpa biaya server, tanpa
timeout fungsi serverless. Unit test engine: `npm run test:engine`.

## Arsitektur

```
  GitHub Actions (cron, gratis)              Vercel (gratis)
 ┌────────────────────────────┐          ┌───────────────────────────┐
 │  binary idx (fzn0x/idx)    │          │  Next.js (app + /api/*)   │
 │  → quotes, history,        │  upsert  │  screener, backtest,      │
 │    lapkeu, dividen, indeks │ ───────► │  paper trading UI         │
 └────────────────────────────┘          │  backtest engine (client) │
                                         └────────────┬──────────────┘
                                                      │
                                         Supabase free tier
                                         ├─ Google OAuth (Supabase Auth)
                                         └─ Postgres: harga historis, lapkeu,
                                            dividen, snapshot fundamental,
                                            portofolio user (RLS)
```

**Kenapa stack ini (brainstorm):**

- **Bukan Python** — serverless Python di Vercel ber-cold start berat dan cron-nya terbatas;
  komputasi backtest paling berat justru paling murah kalau jalan di browser pengguna
  (gratis, tanpa limit 60 detik fungsi hobby plan).
- **Binary Rust `idx` di GitHub Actions** — Actions public repo gratis tak terbatas, jadi
  pipeline data ~950 emiten (yang butuh menit-menit dan pacing anti rate-limit) tidak
  menyentuh kuota Vercel sama sekali. Binary-nya juga punya cache bawaan + fallback
  provider Yahoo→MSN.
- **Supabase free** — auth Google + Postgres 500 MB cukup untuk ±10 tahun OHLCV seluruh
  emiten (±150 MB) + lapkeu + data user, dengan RLS untuk data privat.
- **Yahoo quote proxy** (`/api/quote`) untuk harga live, dengan fallback otomatis ke
  snapshot Supabase.

## Setup

### 1. Supabase (±10 menit)

1. Buat project gratis di [supabase.com](https://supabase.com).
2. Buka **SQL Editor** → jalankan seluruh isi [`supabase/schema.sql`](supabase/schema.sql).
3. Aktifkan login Google: **Authentication → Providers → Google** (butuh OAuth Client ID/Secret
   dari Google Cloud Console; Supabase menampilkan callback URL-nya). Untuk dev lokal,
   tambahkan `http://localhost:3000/auth/callback` di **Authentication → URL Configuration →
   Redirect URLs**.
4. Catat dari **Project Settings → API**: Project URL, `anon` key, dan `service_role` key.

### 2. Jalankan lokal

```bash
npm install
cp .env.example .env.local        # isi NEXT_PUBLIC_SUPABASE_URL & NEXT_PUBLIC_SUPABASE_ANON_KEY
npm run dev                       # http://localhost:3000
```

### 3. Isi data pertama kali (backfill)

Ingestion butuh `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` — bisa lewat `.env.local`
(field non-`NEXT_PUBLIC_` hanya dipakai lokal/CI, tidak ikut ke Vercel).

```bash
npm run ingest:quotes        # snapshot harga seluruh emiten (±5 menit)
npm run ingest:indexes       # IHSG & LQ45 (benchmark backtest)
npm run ingest:history       # OHLCV 10 tahun, inkremental (backfill awal ±30–60 menit)
npm run ingest:fundamentals  # snapshot fundamental per emiten (±15 menit)
npm run ingest:financials    # lapkeu kuartalan+tahunan (±20 menit)
npm run ingest:dividends     # riwayat dividen (±10 menit)
```

Semua aman diulang (upsert). Injest per-simbol untuk debugging:
`tsx ingest/run.ts history --symbols=BBCA,BBRI`.

> ⚠️ Backfill penuh sekali jalan bisa kena rate limit Yahoo (HTTP 429). Tenang — cukup
> jalankan ulang perintah yang sama beberapa jam kemudian; data yang sudah masuh tetap.

### 4. Otomasi (GitHub Actions)

1. Push repo ini ke GitHub (branch default — cron hanya jalan di branch default).
2. **Settings → Secrets and variables → Actions** → tambah `SUPABASE_URL` dan
   `SUPABASE_SERVICE_ROLE_KEY`.
3. Workflow `.github/workflows/ingest.yml` otomatis:
   - **Sen–Jum 16:30 WIB** (setelah bursa tutup): harga, indeks, historis inkremental.
   - **Sabtu 17:00 WIB**: fundamental, lapkeu, dividen (job berat dipisah agar aman).
   - Manual: tab **Actions → Ingest data IDX → Run workflow** → pilih `daily`/`weekly`/`all`.

### 5. Deploy ke Vercel

1. Import repo di Vercel (framework terdeteksi: Next.js, tanpa konfigurasi tambahan).
2. Set Environment Variables: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
   (**Jangan** set `service_role` di Vercel — tidak dibutuhkan web app.)
3. Deploy. Tambahkan domain produksi ke Redirect URLs Supabase.

Biaya: **Rp 0** (Vercel Hobby + Supabase Free + GitHub Actions public).

## Struktur

```
src/
├─ app/                  # halaman Next.js (dashboard, screener, stock, backtest, portofolio)
├─ components/           # UI primitif, chart (lightweight-charts), navigasi
├─ engine/               # backtest engine: indicators, fundamental point-in-time,
│                        # simulator (single & rotasi), metrik performa
└─ lib/                  # REST Supabase, tipe, format IDR, auth
ingest/                  # pipeline data (memanggil binary idx)
supabase/schema.sql      # DDL lengkap + RLS + RPC place_trade
.github/workflows/       # otomasi harian/mingguan
scripts/engine.test.ts   # unit test engine (33 assertion)
```

## Metodologi backtest (jujur itu penting)

- Return dihitung dari `adj_close` (sudah disesuaikan split & dividen → total return).
- Eksekusi: sinyal bar *t* diisi pada penutupan bar *t+1* (saham tunggal); rotasi
  rebalancing di penutupan hari perdana periode.
- Rasio fundamental dihitung **point-in-time**: hanya laporan dengan `end_date + 60 hari
  (lag publikasi) ≤ tanggal evaluasi`, dari lapkeu kuartalan (TTM = 4 kuartal terakhir).
- Biaya default: komisi 0,15% + slippage 0,1% per sisi; lot 100 lembar.
- Batasan yang ditampilkan apa adanya: **survivorship bias** (universe dari listing saat
  ini), riwayat kuartalan Yahoo ±4–5 tahun, eksekusi pakai harga penutupan.

## Disclaimer

Data dari Yahoo Finance/MSN/IDX via alat pihak ketiga — untuk riset dan edukasi pribadi,
bukan nasihat investasi. Backtest bukan jaminan performa masa depan.
