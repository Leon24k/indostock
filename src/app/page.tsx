"use client";

import { Button } from "@/components/ui";
import { ArrowRight, Check, Github } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";

function Reveal({ children, delay = 0 }: { children: ReactNode; delay?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [vis, setVis] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setVis(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          setVis(true);
          io.disconnect();
        }
      },
      { threshold: 0.12 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${delay}ms` }}
      className={`transition-[opacity,transform] duration-500 ease-out ${
        vis ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0"
      }`}
    >
      {children}
    </div>
  );
}

function Shot({ src, alt }: { src: string; alt: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return (
    <img
      src={src}
      alt={alt}
      className="w-full rounded-xl border border-line shadow-2xl shadow-black/40"
    />
  );
}

const fitur = [
  {
    id: "screener",
    img: "/img/screener.png",
    alt: "Tabel screener fundamental indo-stock",
    title: "Saring seluruh emiten dengan fundamental nyata",
    body: "Screener memuat ±950 emiten IDX dengan rasio yang dihitung dari laporan keuangan, bukan angka tempelan. Filter, urutkan, dan ekspor ke CSV.",
    points: [
      "PER, PBV, ROE, ROA, DER, dividend yield, payout ratio, margin, pertumbuhan pendapatan",
      "Filter sektor dan kapitalisasi dengan rentang bebas",
      "Satu klik ke detail saham: chart, lapkeu kuartalan, dividen",
    ],
    cta: { href: "/screener", label: "Buka Screener" },
  },
  {
    id: "backtest",
    img: "/img/backtest.png",
    alt: "Hasil backtest strategi dengan kurva ekuitas",
    title: "Uji strategi pada 10 tahun data, bukan pada perasaan",
    body: "Backtest engine jalan penuh di browser Anda: strategi saham tunggal sampai rotasi portofolio fundamental dengan rebalancing periodik, lengkap dengan biaya dan realisme pasar Indonesia.",
    points: [
      "MA cross, RSI, MACD, breakout untuk saham tunggal",
      "Rotasi portofolio: filter fundamental dinilai ulang tiap rebalancing, ranking PER÷ROE, momentum, dan lainnya",
      "Lot 100 lembar, komisi broker + slippage, benchmark IHSG",
    ],
    cta: { href: "/backtest", label: "Mulai Backtest" },
  },
  {
    id: "portofolio",
    img: "/img/stock-detail.png",
    alt: "Detail saham dengan chart dan laporan keuangan",
    title: "Dari riset ke eksekusi, tanpa risiko",
    body: "Tiap emiten punya halaman lengkap: chart candlestick, 16+ rasio, lapkeu kuartalan & tahunan, riwayat dividen. Setelah yakin dengan strategi, latih eksekusinya di portofolio simulasi.",
    points: [
      "Paper trading dengan validasi server: kas dan lot dicek atomik",
      "Fee broker otomatis (beli 0,15%, jual 0,25%) dan PnL live",
      "Login Google, portofolio privat per akun",
    ],
    cta: { href: "/portofolio", label: "Buka Portofolio" },
  },
];

export default function LandingPage() {
  return (
    <div className="space-y-24 pb-10">
      {/* ---------- HERO ---------- */}
      <section className="pt-10">
        <div className="mx-auto max-w-3xl text-center">
          <Reveal>
            <h1 className="text-4xl font-bold leading-tight tracking-tight sm:text-5xl">
              Riset saham Indonesia,
              <br />
              dari data jadi keputusan.
            </h1>
          </Reveal>
          <Reveal delay={80}>
            <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-ink2">
              Screener fundamental ±950 emiten IDX, backtest strategi atas 10 tahun data
              historis dan laporan keuangan, plus simulasi trading dalam satu alur. Gratis
              dan open source.
            </p>
          </Reveal>
          <Reveal delay={160}>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <Link href="/dashboard">
                <Button variant="primary" size="md">
                  Mulai Riset <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link href="/backtest">
                <Button variant="outline" size="md">
                  Uji Strategi
                </Button>
              </Link>
            </div>
          </Reveal>
          <Reveal delay={220}>
            <p className="mt-4 text-xs text-ink3">
              Data: Yahoo Finance · MSN · idx.co.id via fzn0x/idx
            </p>
          </Reveal>
        </div>
        <Reveal delay={300}>
          <div className="mt-12">
            <Shot src="/img/dashboard.png" alt="Dashboard indo-stock dengan data IHSG" />
          </div>
        </Reveal>
      </section>

      {/* ---------- FITUR ---------- */}
      {fitur.map((f, i) => (
        <section key={f.id} className="grid items-center gap-10 lg:grid-cols-2">
          <Reveal>
            <div className={i % 2 === 1 ? "lg:order-2" : ""}>
              <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">{f.title}</h2>
              <p className="mt-4 leading-relaxed text-ink2">{f.body}</p>
              <ul className="mt-5 space-y-2.5">
                {f.points.map((p) => (
                  <li key={p} className="flex items-start gap-2.5 text-sm leading-relaxed text-ink2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-up" />
                    {p}
                  </li>
                ))}
              </ul>
              <Link
                href={f.cta.href}
                className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-accent hover:underline"
              >
                {f.cta.label} <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </Reveal>
          <Reveal delay={100}>
            <div className={i % 2 === 1 ? "lg:order-1" : ""}>
              <Shot src={f.img} alt={f.alt} />
            </div>
          </Reveal>
        </section>
      ))}

      {/* ---------- METODOLOGI ---------- */}
      <section>
        <Reveal>
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Backtest yang jujur
          </h2>
          <p className="mt-4 max-w-2xl leading-relaxed text-ink2">
            Angka bagus gampang dibuat. Yang sulit adalah backtest yang tidak menipu
            dirinya sendiri, jadi aturan mainnya kami buat eksplisit:
          </p>
        </Reveal>
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {[
            ["Fundamental point-in-time", "Rasio dihitung ulang di tiap tanggal rebalancing dan hanya memakai laporan keuangan yang sudah dipublikasikan (lag 60 hari). Tidak ada lookahead bias."],
            ["Total return", "Return dihitung dari harga yang disesuaikan split dan dividen, bukan harga nominal saja."],
            ["Eksekusi realistis", "Sinyal bar t dieksekusi di penutupan bar t+1, lot 100 lembar, komisi broker dan slippage dipotong dari ekuitas."],
            ["Bias diakui, bukan disembunyikan", "Survivorship bias universe dan keterbatasan riwayat provider ditampilkan apa adanya di halaman hasil."],
          ].map(([t, d], i) => (
            <Reveal key={t} delay={i * 60}>
              <div className="h-full rounded-xl border border-line bg-panel p-5">
                <div className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-up" />
                  <h3 className="text-sm font-semibold">{t}</h3>
                </div>
                <p className="mt-2.5 text-sm leading-relaxed text-ink2">{d}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ---------- STACK ---------- */}
      <section className="rounded-2xl border border-line bg-panel px-6 py-10 sm:px-10">
        <Reveal>
          <div className="grid items-center gap-8 lg:grid-cols-[1fr_auto]">
            <div>
              <h2 className="text-2xl font-bold tracking-tight">Gratis, tanpa server</h2>
              <p className="mt-4 max-w-2xl leading-relaxed text-ink2">
                Aplikasi berjalan di Vercel, data dan login di Supabase free tier, pipeline
                data terotomasi GitHub Actions, dan perhitungan backtest terjadi di browser
                Anda. Tidak ada biaya server, tidak ada kartu kredit. Kode lengkapnya
                open source under MIT.
              </p>
              <div className="mt-4 flex flex-wrap gap-2 text-xs text-ink3">
                {["Next.js", "TypeScript", "Tailwind CSS", "Supabase", "lightweight-charts", "fzn0x/idx"].map((t) => (
                  <span key={t} className="rounded-md border border-line px-2 py-1">
                    {t}
                  </span>
                ))}
              </div>
            </div>
            <a
              href="https://github.com/Leon24k/indostock"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-lg border border-line bg-panel2 px-4 py-2.5 text-sm font-medium hover:border-line2"
            >
              <Github className="h-4 w-4" /> Lihat di GitHub
            </a>
          </div>
        </Reveal>
      </section>

      {/* ---------- CTA AKHIR ---------- */}
      <section className="text-center">
        <Reveal>
          <h2 className="text-3xl font-bold tracking-tight">
            Siap menguji strategi pertamamu?
          </h2>
          <p className="mx-auto mt-4 max-w-xl leading-relaxed text-ink2">
            Mulai dari preset rotasi value-quality: PER maks 15, ROE min 12%, ranking
            PER÷ROE, 10 saham, rebalancing kuartalan. Kurang dari satu menit sampai angkanya
            keluar.
          </p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <Link href="/backtest">
              <Button variant="primary" size="md">
                Mulai Backtest <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
            <Link href="/dashboard">
              <Button variant="outline" size="md">
                Lihat Pasar Sekarang
              </Button>
            </Link>
          </div>
        </Reveal>
      </section>
    </div>
  );
}
