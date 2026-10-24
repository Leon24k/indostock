"use client";

import { getSupabase, supabaseConfigured } from "@/lib/supabase/client";
import { CandlestickChart, FlaskConical, LayoutDashboard, LogOut, Table2, Wallet } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const links = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/screener", label: "Screener", icon: Table2 },
  { href: "/backtest", label: "Backtest", icon: FlaskConical },
  { href: "/portofolio", label: "Portofolio", icon: Wallet },
];

export function Nav() {
  const pathname = usePathname();
  const [email, setEmail] = useState<string | null>(null);
  const configured = supabaseConfigured();

  useEffect(() => {
    if (!configured) return;
    const supabase = getSupabase();
    supabase.auth.getUser().then(({ data }) => setEmail(data.user?.email ?? null));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      setEmail(session?.user?.email ?? null);
    });
    return () => sub.subscription.unsubscribe();
  }, [configured]);

  async function logout() {
    if (!configured) return;
    await getSupabase().auth.signOut();
  }

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-bg/90 backdrop-blur">
      {!configured ? (
        <div className="border-b border-accent2 bg-accent/10 px-4 py-1.5 text-center text-[11px] font-medium text-amber-200/90">
          Mode demo: harga &amp; laporan keuangan adalah data sintetis untuk pratinjau UI.
          Konfigurasikan Supabase untuk data IDX riil (lihat README).
        </div>
      ) : null}
      <div className="mx-auto flex h-14 max-w-[1440px] items-center gap-4 px-4">
        <Link href="/" className="flex items-center gap-2">
          <CandlestickChart className="h-5 w-5 text-accent" />
          <span className="text-sm font-bold tracking-tight">indo&#8209;stock</span>
        </Link>
        <nav className="flex flex-1 items-center gap-1 overflow-x-auto">
          {links.map(({ href, label, icon: Icon }) => {
            const active = pathname === href || (href !== "/" && pathname.startsWith(href));
            return (
              <Link
                key={href}
                href={href}
                className={`flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-sm transition-colors ${
                  active ? "bg-panel2 text-ink font-medium" : "text-ink2 hover:text-ink hover:bg-panel"
                }`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </Link>
            );
          })}
        </nav>
        {email ? (
          <div className="flex items-center gap-2">
            <span className="hidden max-w-40 truncate text-xs text-ink2 sm:block">{email}</span>
            <button
              onClick={logout}
              className="flex items-center gap-1 rounded-lg border border-line px-2.5 py-1.5 text-xs text-ink2 hover:text-ink hover:border-line2"
            >
              <LogOut className="h-3.5 w-3.5" />
              Keluar
            </button>
          </div>
        ) : (
          <Link
            href="/login"
            className="rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:brightness-110"
          >
            Masuk
          </Link>
        )}
      </div>
    </header>
  );
}
