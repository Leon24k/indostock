const idr = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

const num0 = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });
const num2 = new Intl.NumberFormat("id-ID", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const bulan = [
  "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
  "Jul", "Agu", "Sep", "Okt", "Nov", "Des",
];

export function fmtRp(n: number | null | undefined): string {
  if (n == null || !isFinite(n)) return "—";
  return idr.format(n);
}

export function fmtRpCompact(n: number | null | undefined): string {
  if (n == null || !isFinite(n)) return "—";
  const a = Math.abs(n);
  if (a >= 1e12) return `Rp ${num2.format(n / 1e12)} T`;
  if (a >= 1e9) return `Rp ${num2.format(n / 1e9)} M`;
  if (a >= 1e6) return `Rp ${num0.format(n / 1e6)} jt`;
  if (a >= 1e3) return `Rp ${num0.format(n / 1e3)} rb`;
  return `Rp ${num0.format(n)}`;
}

export function fmtNum(n: number | null | undefined, digits = 2): string {
  if (n == null || !isFinite(n)) return "—";
  if (Math.abs(n) >= 1e12) return `${num2.format(n / 1e12)} T`;
  if (Math.abs(n) >= 1e9) return `${num2.format(n / 1e9)} M`;
  return digits === 0 ? num0.format(n) : num2.format(n);
}

export function fmtPct(n: number | null | undefined, digits = 2): string {
  if (n == null || !isFinite(n)) return "—";
  const v = digits === 0 ? num0.format(n) : num2.format(n);
  return `${n > 0 ? "+" : ""}${v}%`;
}

export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso.length === 10 ? iso + "T00:00:00" : iso);
  if (isNaN(d.getTime())) return iso;
  return `${d.getDate()} ${bulan[d.getMonth()]} ${d.getFullYear()}`;
}

export function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${fmtDate(iso)} ${hh}:${mm}`;
}

/** Warna arah: hijau naik, merah turun. */
export function dirClass(n: number | null | undefined): string {
  if (n == null || !isFinite(n) || n === 0) return "text-zinc-400";
  return n > 0 ? "text-up" : "text-down";
}

export function numClass(n: number | null | undefined): string {
  if (n == null || !isFinite(n)) return "text-zinc-600";
  return "";
}
