import type { Metadata } from "next";
import { Nav } from "@/components/nav";
import "./globals.css";

export const metadata: Metadata = {
  title: "indo-stock — Riset & Backtest Saham Indonesia",
  description:
    "Screener fundamental, backtest strategi, dan simulasi trading untuk seluruh saham IDX.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id">
      <body>
        {/*
        THESIS: terminal riset IDX padat-data dengan backtest strategi fundamental
        point-in-time sebagai pusat produk; menolak template dashboard kartu bercahaya.
        OWN-WORLD: permukaan charcoal hangat (bg #0c0f12, panel #13171c), garis rambut
        #252c35, hijau/merah hanya untuk arah pasar, amber #fbbf24 hanya untuk aksi;
        angka tabular di semua data; tanpa gradien/glow/kartu bersarang.
        STORY: pengguna memindai pasar → menyaring emiten berdasar lapkeu → menguji
        strateginya secara historis (biaya & bias dinyatakan) → melatih di portofolio simulasi.
        FIRST VIEWPORT: dashboard: quote IHSG + lebar pasar + top movers + status data,
        navigasi jelas, aksi utama (Backtest) selalu terlihat.
        FORM: Operate/restrained; kepadatan tabel, state lengkap, satu keluarga font sistem.
        FINISH: unreviewed and undocumented is unfinished; this build ends with the finish
        review, the verdict, DESIGN.md, and every shipping raster carrying its provenance.
        */}
        <Nav />
        <main className="mx-auto max-w-[1440px] px-4 py-6">{children}</main>
        <footer className="mx-auto max-w-[1440px] px-4 pb-10 pt-4">
          <p className="text-[11px] leading-relaxed text-ink3">
            Data: Yahoo Finance / MSN / IDX via fzn0x/idx — untuk riset pribadi, bukan nasihat
            investasi. Hasil backtest tidak menjamin performa masa depan; asumsi dan bias
            metode ditampilkan pada halaman Backtest.
          </p>
        </footer>
      </body>
    </html>
  );
}
