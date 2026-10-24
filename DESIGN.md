# DESIGN.md · indo-stock

Dokumentasi visual world yang terbangun (ditulis dari kode yang ada).

## World

Terminal riset IDX padat-data, tema gelap hangat. Mode: **Operate**, tool menghilang di
balik tugas; kepadatan dan konsistensi mengalahkan ekspresi.

## Token

| Peran | Nilai | Pemakaian |
|---|---|---|
| `--color-bg` | `#0c0f12` | latar halaman |
| `--color-panel` | `#13171c` / `--color-panel2: #191f26` | kartu & input, hover baris |
| `--color-line` | `#252c35` / `#303944` | garis rambut, border kontrol |
| `--color-ink` | `#e8ecf1` / `#9aa5b1` / `#5f6b78` | teks utama / sekunder / tersier |
| `--color-up` | `#34d399` | arah naik, badge BELI |
| `--color-down` | `#f87171` | arah turun, badge JUAL |
| `--color-accent` | `#fbbf24` | aksi utama, link aktif, kurva strategi, fokus |

Warna hanyalah bahasa arah/aksi: tidak ada gradien, glow, atau warna dekoratif.
Hover tombol primary memakai `brightness`, bukan perubahan warna teks.

## Tipografi

Satu keluarga font sistem (`--font-sans`). Semua angka data memakai `font-variant-numeric:
tabular-nums` (class `.num` + seluruh `<table>`). Skala: judul halaman 20–24px semibold,
heading kartu 14px semibold, body 14px, label 11–12px; rasio rapat khas product UI.

## Komponen

- **Card**: `rounded-xl border-line bg-panel`, satu garis elevasi (tanpa shadow ganda);
  header kartu `CardHead` dengan sub-label opsional.
- **Button** varian `primary` (amber, teks zinc-950) / `outline` / `ghost` / `danger`,
  ukuran sm/md, state loading berspinner.
- **Form**: `Field` (label + hint) mengelilingi `Input`/`Select` latar panel2.
- **Tabel**: header sticky uppercase 11px, baris hover panel2, angka rata kanan tabular;
  paginasi di kaki kartu.
- **Metrik**: kartu kecil (MetricCard/Stat) dengan nilai besar semibold, label 11px, sub-metrik;
  tanpa ikon dekoratif.
- **Notice** tone warn/error/info; **EmptyState** selalu menjelaskan langkah pemulihan.
- **Chart**: lightweight-charts, grid rambut transparan, candlestick hijau/merah, volume
  histogram bawah, line chart amber (strategi) vs slate #94a3b8 (benchmark), drawdown merah
  dengan formatter persen.

## Permukaan browser

`color-scheme: dark`, selection amber gelap, caret amber, focus ring amber 2px,
scrollbar zinc custom, scrollbar-color untuk Firefox.

## Bahasa & nada

UI Bahasa Indonesia; istilah pasar standar (PER, PBV, ROE, DER, lot, lapkeu). Angka format
`id-ID` (Rp, koma desimal). Copy error menyebut penyebab + pemulihan ("Jalankan ingestion
dulu"). Disclaimer metodologi backtest tampil di setiap hasil.

## Tata letak

Kontainer maks 1440px. Dashboard: grid 3 kartu ringkasan + 3 kartu movers. Screener: panel
filter grid responsif (2→9 kolom) di atas tabel min-1100px scroll-x. Backtest: dua kolom
asimetris `[380px_1fr]` dengan form kiri, hasil kanan; mobile menumpuk. Portofolio: `[1fr_340px]`.

## Dilarang dalam world ini

Kartu ikon+judul+teks sebagai struktur halaman, kicker/eyebrow, gradient text, glassmorphism,
border-left warna sebagai aksen, sparkline dekoratif, monospace kostum, emoji sebagai ikon.
