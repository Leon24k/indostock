-- Migration init: skema lengkap indo-stock (idempotent, aman dijalankan ulang).
-- Tabel data pasar + view screener + tabel user + RLS + RPC paper trading.

-- ---------- TABEL DATA PASAR (baca publik) ----------

create table if not exists public.stocks (
  symbol            text primary key,
  name              text not null,
  sector            text,
  industry          text,
  shares_outstanding double precision,
  market_cap        double precision,
  updated_at        timestamptz not null default now()
);

create table if not exists public.daily_prices (
  symbol   text not null references public.stocks (symbol) on delete cascade,
  date     date not null,
  open     double precision,
  high     double precision,
  low      double precision,
  close    double precision not null,
  adj_close double precision,
  volume   bigint,
  primary key (symbol, date)
);
create index if not exists daily_prices_date_idx on public.daily_prices (date);

create table if not exists public.quotes_latest (
  symbol            text primary key references public.stocks (symbol) on delete cascade,
  price             double precision,
  change            double precision,
  change_pct        double precision,
  previous_close    double precision,
  open              double precision,
  day_high          double precision,
  day_low           double precision,
  volume            bigint,
  avg_volume_3m     bigint,
  market_cap        double precision,
  pe_trailing       double precision,
  pe_forward        double precision,
  eps_ttm           double precision,
  price_to_book     double precision,
  dividend_yield_pct double precision,
  week52_high       double precision,
  week52_low        double precision,
  sma50             double precision,
  sma200            double precision,
  market_state      text,
  market_time       timestamptz,
  updated_at        timestamptz not null default now()
);

-- Snapshot fundamental (untuk screener). as_of = tanggal ingest (point-in-time).
create table if not exists public.fundamentals (
  symbol text not null references public.stocks (symbol) on delete cascade,
  as_of  date not null,
  market_cap double precision, beta double precision,
  pe_trailing double precision, pe_forward double precision, peg double precision,
  price_to_book double precision, price_to_sales double precision,
  ev_to_ebitda double precision, ev_to_revenue double precision,
  roe_pct double precision, roa_pct double precision,
  gross_margin_pct double precision, operating_margin_pct double precision, net_margin_pct double precision,
  debt_to_equity double precision, current_ratio double precision, quick_ratio double precision,
  total_debt double precision, total_cash double precision,
  revenue_growth_pct double precision, earnings_growth_pct double precision,
  revenue_cagr_5y_pct double precision, eps_growth_3y_pct double precision,
  dividend_yield_pct double precision, payout_ratio_pct double precision, ex_dividend_date date,
  eps_ttm double precision, eps_forward double precision, book_value double precision,
  recommendation text, target_mean double precision, target_high double precision, target_low double precision,
  analysts int,
  fiscal_year_end date, most_recent_quarter date,
  primary key (symbol, as_of)
);
create index if not exists fundamentals_symbol_idx on public.fundamentals (symbol, as_of desc);

-- Laporan keuangan kuartalan/tahunan (bahan backtest fundamental point-in-time)
create table if not exists public.financials (
  symbol    text not null references public.stocks (symbol) on delete cascade,
  end_date  date not null,
  period    text not null check (period in ('quarterly', 'annual')),
  revenue double precision, gross_profit double precision, operating_income double precision,
  ebitda double precision, ebit double precision,
  interest_income double precision, interest_expense double precision, net_interest_income double precision,
  pretax_income double precision, tax_provision double precision,
  net_income double precision, net_income_common double precision,
  eps_basic double precision, eps_diluted double precision,
  total_assets double precision, total_liabilities double precision, stockholders_equity double precision,
  cash_and_equivalents double precision, total_debt double precision, net_debt double precision,
  shares_outstanding double precision,
  cf_operating double precision, cf_investing double precision, cf_financing double precision,
  capex double precision, free_cash_flow double precision, dividends_paid double precision,
  primary key (symbol, end_date, period)
);

create table if not exists public.dividends (
  symbol  text not null references public.stocks (symbol) on delete cascade,
  ex_date date not null,
  amount  double precision not null,
  primary key (symbol, ex_date, amount)
);

create table if not exists public.ingest_log (
  id         bigint generated always as identity primary key,
  kind       text not null,
  ok         boolean not null,
  rows_written int not null default 0,
  detail     text,
  started_at timestamptz not null default now(),
  finished_at timestamptz
);

-- ---------- VIEW UNTUK SCREENER ----------
-- Snapshot fundamental terbaru per simbol
create or replace view public.fundamentals_current with (security_invoker = on) as
select distinct on (symbol) *
from public.fundamentals
order by symbol, as_of desc;

create or replace view public.screener_data with (security_invoker = on) as
select
  q.symbol, s.name, s.sector, s.industry,
  q.price, q.change, q.change_pct, q.volume,
  (q.price * q.volume) as value,
  q.avg_volume_3m, q.market_cap,
  q.pe_trailing, q.pe_forward, q.price_to_book, q.eps_ttm, q.dividend_yield_pct,
  q.week52_high, q.week52_low, q.sma50, q.sma200, q.market_state, q.updated_at,
  f.roe_pct, f.roa_pct, f.gross_margin_pct, f.operating_margin_pct, f.net_margin_pct,
  f.debt_to_equity, f.current_ratio, f.quick_ratio,
  f.revenue_growth_pct, f.earnings_growth_pct, f.peg, f.price_to_sales,
  f.payout_ratio_pct, f.book_value, f.recommendation, f.target_mean,
  f.dividend_yield_pct as f_dividend_yield_pct
from public.quotes_latest q
join public.stocks s on s.symbol = q.symbol
left join public.fundamentals_current f on f.symbol = q.symbol;

-- kolom `value` (nilai transaksi) = price * volume

-- ---------- TABEL USER (private per user) ----------

create table if not exists public.portfolios (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  name        text not null,
  initial_cash double precision not null default 100000000 check (initial_cash > 0),
  cash        double precision not null default 100000000,
  created_at  timestamptz not null default now()
);

create table if not exists public.trades (
  id           uuid primary key default gen_random_uuid(),
  portfolio_id uuid not null references public.portfolios (id) on delete cascade,
  user_id      uuid not null references auth.users (id) on delete cascade,
  symbol       text not null,
  side         text not null check (side in ('buy', 'sell')),
  quantity     numeric not null check (quantity > 0),
  price        numeric not null check (price > 0),
  fee          numeric not null default 0 check (fee >= 0),
  traded_at    timestamptz not null default now()
);
create index if not exists trades_portfolio_idx on public.trades (portfolio_id, traded_at);

create table if not exists public.watchlist (
  user_id  uuid not null references auth.users (id) on delete cascade,
  symbol   text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, symbol)
);

create table if not exists public.saved_backtests (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  name       text not null,
  config     jsonb not null,
  metrics    jsonb not null,
  created_at timestamptz not null default now()
);

-- ---------- RPC: eksekusi paper trading (atomik) ----------
create or replace function public.place_trade(
  p_portfolio_id uuid,
  p_symbol text,
  p_side text,
  p_quantity numeric,
  p_price numeric,
  p_fee_pct numeric default 0.15
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_cash double precision;
  v_held double precision := 0;
  v_fee double precision;
  v_gross double precision;
begin
  if v_user is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;
  if p_side not in ('buy', 'sell') or p_quantity <= 0 or p_price <= 0 then
    raise exception 'INVALID_ARGUMENT';
  end if;

  select cash into v_cash from public.portfolios
  where id = p_portfolio_id and user_id = v_user for update;
  if not found then
    raise exception 'PORTFOLIO_NOT_FOUND';
  end if;

  select coalesce(sum(case side when 'buy' then quantity else -quantity end), 0)
  into v_held
  from public.trades where portfolio_id = p_portfolio_id and symbol = p_symbol;

  v_gross := p_price * p_quantity;
  v_fee := v_gross * p_fee_pct / 100.0;

  if p_side = 'buy' then
    if v_cash < v_gross + v_fee then
      return jsonb_build_object('ok', false, 'error', 'KAS_TIDAK_CUKUP',
        'need', v_gross + v_fee, 'cash', v_cash);
    end if;
    update public.portfolios set cash = cash - (v_gross + v_fee) where id = p_portfolio_id;
  else
    if v_held < p_quantity then
      return jsonb_build_object('ok', false, 'error', 'LOT_TIDAK_CUKUP', 'held', v_held);
    end if;
    update public.portfolios set cash = cash + (v_gross - v_fee) where id = p_portfolio_id;
  end if;

  insert into public.trades (portfolio_id, user_id, symbol, side, quantity, price, fee)
  values (p_portfolio_id, v_user, p_symbol, p_side, p_quantity, p_price, v_fee);

  return jsonb_build_object('ok', true, 'cash', (select cash from public.portfolios where id = p_portfolio_id));
end;
$$;

-- ---------- ROW LEVEL SECURITY ----------

alter table public.stocks          enable row level security;
alter table public.daily_prices    enable row level security;
alter table public.quotes_latest   enable row level security;
alter table public.fundamentals    enable row level security;
alter table public.financials      enable row level security;
alter table public.dividends       enable row level security;
alter table public.ingest_log      enable row level security;

drop policy if exists "public read stocks"        on public.stocks;
drop policy if exists "public read daily_prices"  on public.daily_prices;
drop policy if exists "public read quotes_latest" on public.quotes_latest;
drop policy if exists "public read fundamentals"  on public.fundamentals;
drop policy if exists "public read financials"    on public.financials;
drop policy if exists "public read dividends"     on public.dividends;
drop policy if exists "public read ingest_log"    on public.ingest_log;

create policy "public read stocks"        on public.stocks        for select to anon, authenticated using (true);
create policy "public read daily_prices"  on public.daily_prices  for select to anon, authenticated using (true);
create policy "public read quotes_latest" on public.quotes_latest for select to anon, authenticated using (true);
create policy "public read fundamentals"  on public.fundamentals  for select to anon, authenticated using (true);
create policy "public read financials"    on public.financials    for select to anon, authenticated using (true);
create policy "public read dividends"     on public.dividends     for select to anon, authenticated using (true);
create policy "public read ingest_log"    on public.ingest_log    for select to anon, authenticated using (true);

alter table public.portfolios       enable row level security;
alter table public.trades           enable row level security;
alter table public.watchlist        enable row level security;
alter table public.saved_backtests  enable row level security;

drop policy if exists "own portfolios" on public.portfolios;
drop policy if exists "own trades" on public.trades;
drop policy if exists "own watchlist" on public.watchlist;
drop policy if exists "own saved_backtests" on public.saved_backtests;

create policy "own portfolios" on public.portfolios
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own trades" on public.trades
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own watchlist" on public.watchlist
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own saved_backtests" on public.saved_backtests
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
