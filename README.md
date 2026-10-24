<div align="center">

# indo-stock

**Indonesian stock research & backtesting**: fundamental screener, point-in-time strategy
backtesting, and paper trading for the entire IDX universe.

[![Ingest data IDX](https://github.com/Leon24k/indostock/actions/workflows/ingest.yml/badge.svg)](https://github.com/Leon24k/indostock/actions/workflows/ingest.yml)
[![Next.js 15](https://img.shields.io/badge/Next.js_15-000000?style=flat-square&logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS_4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![Supabase](https://img.shields.io/badge/Supabase-3FCF8E?style=flat-square&logo=supabase&logoColor=black)](https://supabase.com)
[![License: MIT](https://img.shields.io/badge/License-MIT-22c55e?style=flat-square)](LICENSE)

</div>

---

![Dashboard](docs/img/dashboard.png)

## About

indo-stock is an Indonesian capital market research platform that runs entirely on free
infrastructure with no servers to manage: the app on **Vercel**, data & authentication on
**Supabase**, and an automated data pipeline on **GitHub Actions**. Heavy backtest
computation runs directly in the user's browser: no server cost, no execution time limits.

Market data is powered by [fzn0x/idx](https://github.com/fzn0x/idx) (Yahoo Finance, MSN
Money, idx.co.id) with automatic provider fallback.

## Features

| Feature | Details |
|---|---|
| **Fundamental screener** | ~950 listed companies: P/E, P/B, ROE, ROA, DER, dividend yield, payout ratio, margins, revenue growth, PEG, market cap, sector. Sorting, range filters, CSV export |
| **Stock profile** | Candlestick + volume chart, 16+ fundamental ratios, quarterly & annual financial statements (income, balance sheet, cash flow), dividend history, watchlist |
| **Strategy backtesting** ⭐ | Two modes: *single stock* (MA cross, RSI, MACD, breakout, buy & hold) and *fundamental portfolio rotation* with periodic rebalancing |
| **Paper trading** | Virtual portfolios with atomic server-side validation (cash & lot checks), automatic broker fees, live PnL, trade history |
| **User accounts** | Google sign-in (Supabase Auth), per-user private data via Row Level Security |
| **Demo mode** | With zero configuration, the app runs automatically on a synthetic dataset for UI preview |

## Backtest Engine

Built from scratch in TypeScript, executed fully client-side, with unit tests covering
critical components (indicators, fundamental calculations, portfolio simulation, metrics).

- **Point-in-time fundamentals**: ratios are recomputed at every rebalancing date using
  only financial statements published by then (60-day reporting lag), so there is no
  lookahead bias
- **Indonesian market realism**: 100-share lots, broker commission + slippage per side,
  IHSG benchmark
- **Total return**: computed from split- & dividend-adjusted prices
- **Full metrics**: CAGR, Sharpe, Sortino, Calmar, max drawdown + duration, win rate,
  profit factor, exposure, turnover, monthly return heatmap, equity curve vs benchmark
- **Trade log**: every simulated buy/sell is recorded with its reason

![Backtest](docs/img/backtest.png)

## Gallery

| Screener | Stock Profile |
|:---:|:---:|
| ![Screener](docs/img/screener.png) | ![Stock profile](docs/img/stock-detail.png) |

## Architecture

```
  GitHub Actions (cron)                     Vercel (hobby)
 ┌───────────────────────────┐          ┌────────────────────────────┐
 │ idx binary (fzn0x/idx)    │          │ Next.js: app + /api/*      │
 │ quotes · history ·        │  upsert  │ screener · backtest ·      │
 │ financials · dividends ·  │ ───────► │ paper trading              │
 │ indexes                   │          │ backtest engine (browser)  │
 └───────────────────────────┘          └─────────────┬──────────────┘
                                                      │
                                        Supabase (free tier)
                                        ├─ Auth: Google OAuth
                                        └─ Postgres: historical prices, financials,
                                           dividends, user portfolios (RLS)
```

| Layer | Technology |
|---|---|
| Frontend & API | Next.js 15 (App Router), React 19, Tailwind CSS 4 |
| Charts | lightweight-charts |
| Database & Auth | Supabase (Postgres + RLS + Google Auth) |
| Data pipeline | Node + Rust binary [fzn0x/idx](https://github.com/fzn0x/idx), GitHub Actions |
| Backtest engine | Pure TypeScript, client-side, in `src/engine/` |

## Getting Started

Prerequisites: Node.js 20+ and a Supabase project (free tier). The `idx` data binary is
downloaded automatically during `npm install`.

```bash
npm install
cp .env.example .env.local        # fill in credentials from Supabase -> Settings -> API
```

Apply the database schema: run the initial migration
[`supabase/migrations/20261025000000_init.sql`](supabase/migrations/20261025000000_init.sql)
in the Supabase SQL Editor, or let CI apply it automatically once the `SUPABASE_DB_URL`
secret is set. Then seed the data:

```bash
npm run ingest:quotes        # daily quote snapshot, ~950 tickers
npm run ingest:indexes       # IHSG & LQ45 benchmarks
npm run ingest:history       # historical OHLCV (incremental; initial backfill ~60 min)
npm run ingest:fundamentals  # fundamental snapshot per ticker
npm run ingest:financials    # quarterly & annual financial statements
npm run ingest:dividends     # dividend history
```

All commands are idempotent and safe to re-run (e.g. after hitting provider rate limits).
The backtest engine ships with unit tests: `npm run test:engine`.

```bash
npm run dev                   # http://localhost:3000
```

## Data Automation

The [`ingest.yml`](.github/workflows/ingest.yml) workflow runs automatically on the
default branch (once the `SUPABASE_URL` & `SUPABASE_SERVICE_ROLE_KEY` secrets are set):

| Schedule | Job |
|---|---|
| Mon-Fri, 16:30 WIB (UTC+7) | Daily quotes, indexes, incremental price history |
| Saturday, 17:00 WIB | Fundamentals, financial statements, dividends |
| Manual | Actions -> *Ingest data IDX* -> Run workflow (`daily` / `weekly` / `all`) |

Schema migrations in [`supabase/migrations/`](supabase/migrations) are applied automatically
by [`migrate.yml`](.github/workflows/migrate.yml) on every push to `main` that touches the
folder: add a new `<yyyymmddhhmmss>_name.sql` file, push, and CI runs `supabase db push`
against the project (requires the `SUPABASE_DB_URL` secret, the session-pooler connection
string from the Supabase *Connect* dialog). Applied migrations are tracked in
`supabase_migrations.schema_migrations` and never run twice.

## Deployment

Import the repository into Vercel, set the environment variables
`NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` (never `service_role`;
that key belongs to the pipeline only), and deploy. Every push to `main` deploys
automatically. Add the production domain to the Supabase redirect URLs.

## Methodology & Limitations

- Single-stock signals execute on the next bar's close (never the signal bar); portfolio
  rotation rebalances on the first trading day of each period.
- Fundamental ratios derive from quarterly statements (4-quarter TTM) with a 60-day
  publication lag.
- Known limitations, disclosed in the UI: universe based on current listings (survivorship
  bias), ~4-5 years of quarterly history from the provider, execution at closing prices.
- Data comes from third parties (Yahoo Finance / MSN / IDX) for research and education
  only; it is not investment advice. Past backtest performance does not guarantee future
  results.

## Project Structure

```
src/
├─ app/          pages (dashboard, screener, stock, backtest, portfolio)
├─ components/   UI primitives, charts, navigation
├─ engine/       backtest engine: indicators, point-in-time fundamentals, simulation, metrics
└─ lib/          Supabase clients, REST layer, types, formatting
ingest/          data pipeline (invokes the idx binary)
supabase/        database migrations (DDL + RLS + RPC), auto-applied by CI
.github/         data automation workflows
scripts/         engine unit tests
```

## License

[MIT](LICENSE) © 2026 Leon24k
