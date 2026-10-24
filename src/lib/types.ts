// Tipe baris database (PostgREST JSON).

export type ScreenerRow = {
  symbol: string;
  name: string;
  sector: string | null;
  industry: string | null;
  price: number | null;
  change: number | null;
  change_pct: number | null;
  volume: number | null;
  value: number | null;
  avg_volume_3m: number | null;
  market_cap: number | null;
  pe_trailing: number | null;
  pe_forward: number | null;
  price_to_book: number | null;
  eps_ttm: number | null;
  dividend_yield_pct: number | null;
  week52_high: number | null;
  week52_low: number | null;
  sma50: number | null;
  sma200: number | null;
  market_state: string | null;
  updated_at: string;
  roe_pct: number | null;
  roa_pct: number | null;
  gross_margin_pct: number | null;
  operating_margin_pct: number | null;
  net_margin_pct: number | null;
  debt_to_equity: number | null;
  current_ratio: number | null;
  quick_ratio: number | null;
  revenue_growth_pct: number | null;
  earnings_growth_pct: number | null;
  peg: number | null;
  price_to_sales: number | null;
  payout_ratio_pct: number | null;
  book_value: number | null;
  recommendation: string | null;
  target_mean: number | null;
  f_dividend_yield_pct: number | null;
};

export type PriceRow = {
  date: string;
  open: number | null;
  high: number | null;
  low: number | null;
  close: number;
  adj_close: number | null;
  volume: number | null;
};

export type FinancialRow = {
  symbol: string;
  end_date: string;
  period: "quarterly" | "annual";
  revenue: number | null;
  gross_profit: number | null;
  operating_income: number | null;
  ebitda: number | null;
  ebit: number | null;
  interest_income: number | null;
  interest_expense: number | null;
  net_interest_income: number | null;
  pretax_income: number | null;
  tax_provision: number | null;
  net_income: number | null;
  net_income_common: number | null;
  eps_basic: number | null;
  eps_diluted: number | null;
  total_assets: number | null;
  total_liabilities: number | null;
  stockholders_equity: number | null;
  cash_and_equivalents: number | null;
  total_debt: number | null;
  net_debt: number | null;
  shares_outstanding: number | null;
  cf_operating: number | null;
  cf_investing: number | null;
  cf_financing: number | null;
  capex: number | null;
  free_cash_flow: number | null;
  dividends_paid: number | null;
};

export type DividendRow = { symbol: string; ex_date: string; amount: number };

export type StockRow = {
  symbol: string;
  name: string;
  sector: string | null;
  industry: string | null;
  shares_outstanding: number | null;
  market_cap: number | null;
  updated_at: string;
};

export type IngestLogRow = {
  id: number;
  kind: string;
  ok: boolean;
  rows_written: number;
  detail: string | null;
  started_at: string;
  finished_at: string | null;
};

export type PortfolioRow = {
  id: string;
  user_id: string;
  name: string;
  initial_cash: number;
  cash: number;
  created_at: string;
};

export type TradeRow = {
  id: string;
  portfolio_id: string;
  user_id: string;
  symbol: string;
  side: "buy" | "sell";
  quantity: number;
  price: number;
  fee: number;
  traded_at: string;
};

export type SavedBacktestRow = {
  id: string;
  user_id: string;
  name: string;
  config: unknown;
  metrics: unknown;
  created_at: string;
};

export type LiveQuote = {
  symbol: string;
  price: number | null;
  change_pct: number | null;
  previous_close: number | null;
  day_high: number | null;
  day_low: number | null;
  volume: number | null;
  market_state: string | null;
};
