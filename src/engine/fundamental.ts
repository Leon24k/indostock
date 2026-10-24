import { addDays, idxAtOrBefore } from "./indicators";

// ============================================================
// Fundamental point-in-time: hitung rasio (PER, PBV, ROE, dst)
// untuk tanggal historis TANPA lookahead bias — hanya memakai
// laporan keuangan yang sudah "tersedia" (end_date + lag publikasi).
// ============================================================

export type QuarterInput = {
  endDate: string; // 'YYYY-MM-DD' akhir kuartal
  period: "quarterly" | "annual";
  revenue: number | null;
  netIncome: number | null;
  netIncomeCommon: number | null;
  epsBasic: number | null;
  equity: number | null;
  totalAssets: number | null;
  totalDebt: number | null;
  shares: number | null;
};

export type DividendInput = { exDate: string; amount: number };

export type PtFundamentals = {
  epsTtm: number | null;
  per: number | null;
  pbv: number | null;
  roe: number | null; // desimal, mis. 0.15 = 15%
  der: number | null;
  netMargin: number | null;
  revGrowth: number | null; // YoY TTM, desimal
  divYield: number | null; // desimal
  payout: number | null; // desimal
  earningsYield: number | null; // desimal
};

type Quarter = Omit<QuarterInput, "period">;

export class FundamentalSeries {
  private quarters: Quarter[] = [];
  private divDates: string[] = [];
  private divAmounts: number[] = [];
  private reportLagDays: number;
  private fallbackShares: number | null = null;

  constructor(
    rows: QuarterInput[],
    dividends: DividendInput[],
    opts?: { reportLagDays?: number },
  ) {
    this.reportLagDays = opts?.reportLagDays ?? 60;
    // Utamakan deret kuartalan; fallback ke tahunan jika kuartalan terlalu sedikit.
    let qs = rows.filter((r) => r.period === "quarterly");
    if (qs.length < 4) {
      const as = rows.filter((r) => r.period === "annual");
      if (as.length > qs.length) qs = as;
    }
    const seen = new Set<string>();
    for (const r of [...qs].sort((a, b) => (a.endDate < b.endDate ? -1 : 1))) {
      if (seen.has(r.endDate)) continue;
      seen.add(r.endDate);
      this.quarters.push({
        endDate: r.endDate,
        revenue: r.revenue,
        netIncome: r.netIncome,
        netIncomeCommon: r.netIncomeCommon,
        epsBasic: r.epsBasic,
        equity: r.equity,
        totalAssets: r.totalAssets,
        totalDebt: r.totalDebt,
        shares: r.shares,
      });
      if (r.shares != null) this.fallbackShares = r.shares;
    }
    const divs = [...dividends].sort((a, b) => (a.exDate < b.exDate ? -1 : 1));
    for (const d of divs) {
      this.divDates.push(d.exDate);
      this.divAmounts.push(d.amount);
    }
  }

  get hasData(): boolean {
    return this.quarters.length >= 4;
  }

  private quartersAvailableUpTo(date: string): Quarter[] {
    const cutoff = addDays(date, -this.reportLagDays);
    // endDate + lag <= date  =>  endDate <= date - lag
    const endDates = this.quarters.map((q) => q.endDate);
    const i = idxAtOrBefore(endDates, cutoff);
    return i < 0 ? [] : this.quarters.slice(0, i + 1);
  }

  /** Rasio fundamental pada `date` dengan harga penutupan RAW (bukan adj) `rawClose`. */
  metricsAt(date: string, rawClose: number): PtFundamentals {
    const avail = this.quartersAvailableUpTo(date);
    const empty: PtFundamentals = {
      epsTtm: null, per: null, pbv: null, roe: null, der: null,
      netMargin: null, revGrowth: null, divYield: null, payout: null,
      earningsYield: null,
    };
    if (avail.length < 4 || !(rawClose > 0)) return empty;

    const last4 = avail.slice(-4);
    const prev4 = avail.slice(-8, -4);

    const shares = [...avail].reverse().find((q) => q.shares != null && q.shares > 0)?.shares
      ?? this.fallbackShares;

    // EPS TTM: jumlah eps_basic 4 kuartal; fallback laba bersama / jumlah saham.
    let epsTtm: number | null = null;
    if (last4.every((q) => q.epsBasic != null && q.epsBasic > -1e12)) {
      epsTtm = last4.reduce((a, q) => a + (q.epsBasic ?? 0), 0);
    }
    const niTtm = last4.reduce((a, q) => a + (q.netIncomeCommon ?? q.netIncome ?? 0), 0);
    if (epsTtm == null && shares != null && shares > 0) {
      const hasNi = last4.some((q) => q.netIncomeCommon != null || q.netIncome != null);
      if (hasNi) epsTtm = niTtm / shares;
    }
    if (epsTtm == null || !isFinite(epsTtm) || epsTtm <= -1e12) epsTtm = null;

    const equity = [...avail].reverse().find((q) => q.equity != null && q.equity > 0)?.equity ?? null;
    const debt = [...avail].reverse().find((q) => q.totalDebt != null)?.totalDebt ?? null;

    const revTtm = last4.reduce((a, q) => a + (q.revenue ?? 0), 0);
    const revPrev = prev4.length === 4 ? prev4.reduce((a, q) => a + (q.revenue ?? 0), 0) : null;

    // Dividen TTM: ex-date dalam 365 hari terakhir.
    let divTtm = 0;
    {
      const from = addDays(date, -365);
      let i = idxAtOrBefore(this.divDates, date);
      while (i >= 0 && this.divDates[i] > from) {
        divTtm += this.divAmounts[i];
        i--;
      }
    }

    const per = epsTtm && epsTtm > 0 ? rawClose / epsTtm : null;
    const pbv =
      equity != null && shares != null && shares > 0 && equity > 0
        ? rawClose / (equity / shares)
        : null;
    const roe = equity != null && equity > 0 ? niTtm / equity : null;
    const der = equity != null && equity > 0 && debt != null ? debt / equity : null;
    const netMargin = revTtm > 0 ? niTtm / revTtm : null;
    const revGrowth = revPrev != null && revPrev > 0 ? revTtm / revPrev - 1 : null;
    const divYield = divTtm > 0 ? divTtm / rawClose : 0;
    const payout = epsTtm && epsTtm > 0 && divTtm > 0 ? divTtm / epsTtm : null;
    const earningsYield = epsTtm && epsTtm > 0 ? epsTtm / rawClose : null;

    return { epsTtm, per, pbv, roe, der, netMargin, revGrowth, divYield, payout, earningsYield };
  }
}
