// Indikator teknikal — semua mengembalikan array sepanjang input, NaN jika belum terdefinisi.

export function sma(v: number[], p: number): number[] {
  const out = new Array<number>(v.length).fill(NaN);
  if (p <= 0) return out;
  let sum = 0;
  for (let i = 0; i < v.length; i++) {
    sum += v[i];
    if (i >= p) sum -= v[i - p];
    if (i >= p - 1) out[i] = sum / p;
  }
  return out;
}

export function ema(v: number[], p: number): number[] {
  const out = new Array<number>(v.length).fill(NaN);
  if (p <= 0 || v.length < p) return out;
  const k = 2 / (p + 1);
  let prev = 0;
  for (let i = 0; i < p; i++) prev += v[i];
  prev /= p;
  out[p - 1] = prev;
  for (let i = p; i < v.length; i++) {
    prev = v[i] * k + prev * (1 - k);
    out[i] = prev;
  }
  return out;
}

export function rsi(v: number[], p = 14): number[] {
  const out = new Array<number>(v.length).fill(NaN);
  if (p <= 0 || v.length <= p) return out;
  let gain = 0;
  let loss = 0;
  for (let i = 1; i <= p; i++) {
    const d = v[i] - v[i - 1];
    if (d >= 0) gain += d;
    else loss -= d;
  }
  let ag = gain / p;
  let al = loss / p;
  out[p] = al === 0 ? 100 : 100 - 100 / (1 + ag / al);
  for (let i = p + 1; i < v.length; i++) {
    const d = v[i] - v[i - 1];
    ag = (ag * (p - 1) + (d > 0 ? d : 0)) / p;
    al = (al * (p - 1) + (d < 0 ? -d : 0)) / p;
    out[i] = al === 0 ? 100 : 100 - 100 / (1 + ag / al);
  }
  return out;
}

export function macd(v: number[], fast = 12, slow = 26, sig = 9) {
  const ef = ema(v, fast);
  const es = ema(v, slow);
  const line = v.map((_, i) => (isNaN(ef[i]) || isNaN(es[i]) ? NaN : ef[i] - es[i]));
  const firstValid = line.findIndex((x) => !isNaN(x));
  const signal = new Array<number>(v.length).fill(NaN);
  if (firstValid >= 0) {
    const sub = ema(line.slice(firstValid).map((x) => (isNaN(x) ? 0 : x)), sig);
    for (let i = 0; i < sub.length; i++) signal[firstValid + i] = sub[i];
  }
  const hist = line.map((x, i) => (isNaN(x) || isNaN(signal[i]) ? NaN : x - signal[i]));
  return { line, signal, hist };
}

export function roc(v: number[], p: number): number[] {
  const out = new Array<number>(v.length).fill(NaN);
  for (let i = p; i < v.length; i++) {
    if (v[i - p] !== 0) out[i] = v[i] / v[i - p] - 1;
  }
  return out;
}

export function rollingExtremes(v: number[], p: number): { max: number[]; min: number[] } {
  const mx = new Array<number>(v.length).fill(NaN);
  const mn = new Array<number>(v.length).fill(NaN);
  for (let i = p - 1; i < v.length; i++) {
    let hi = -Infinity;
    let lo = Infinity;
    for (let j = i - p + 1; j <= i; j++) {
      if (v[j] > hi) hi = v[j];
      if (v[j] < lo) lo = v[j];
    }
    mx[i] = hi;
    mn[i] = lo;
  }
  return { max: mx, min: mn };
}

export function atr(
  c: { high: number; low: number; close: number }[],
  p = 14,
): number[] {
  const out = new Array<number>(c.length).fill(NaN);
  if (c.length < p || p <= 0) return out;
  const tr: number[] = [c[0].high - c[0].low];
  for (let i = 1; i < c.length; i++) {
    tr.push(
      Math.max(
        c[i].high - c[i].low,
        Math.abs(c[i].high - c[i - 1].close),
        Math.abs(c[i].low - c[i - 1].close),
      ),
    );
  }
  let prev = 0;
  for (let i = 0; i < p; i++) prev += tr[i];
  prev /= p;
  out[p - 1] = prev;
  for (let i = p; i < c.length; i++) {
    prev = (prev * (p - 1) + tr[i]) / p;
    out[i] = prev;
  }
  return out;
}

export function stdev(v: number[]): number {
  if (v.length < 2) return 0;
  const m = v.reduce((a, b) => a + b, 0) / v.length;
  return Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (v.length - 1));
}

export function mean(v: number[]): number {
  if (v.length === 0) return 0;
  return v.reduce((a, b) => a + b, 0) / v.length;
}

/** Indeks terakhir dengan dates[i] <= target (tanggal format 'YYYY-MM-DD', terurut naik). -1 jika tidak ada. */
export function idxAtOrBefore(dates: string[], target: string): number {
  let lo = 0;
  let hi = dates.length - 1;
  let res = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (dates[mid] <= target) {
      res = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return res;
}

export function addDays(isoDate: string, days: number): string {
  const d = new Date(isoDate + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
