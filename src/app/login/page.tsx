"use client";

import { getSupabase, supabaseConfigured } from "@/lib/supabase/client";
import { Card, EmptyState, Notice } from "@/components/ui";
import Link from "next/link";

export default function LoginPage() {
  const configured = supabaseConfigured();

  async function loginGoogle() {
    if (!configured) return;
    await getSupabase().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
  }

  return (
    <div className="mx-auto max-w-md py-16">
      <Card>
        {configured ? (
          <div className="flex flex-col items-center gap-4 px-6 py-10 text-center">
            <h1 className="text-lg font-semibold">Masuk ke indo-stock</h1>
            <p className="text-sm leading-relaxed text-ink2">
              Masuk dengan Google untuk menyimpan portofolio simulasi, hasil backtest, dan
              watchlist. Data pasar tetap bisa diakses tanpa login.
            </p>
            <button
              onClick={loginGoogle}
              className="mt-2 flex w-full max-w-xs items-center justify-center gap-3 rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-zinc-900 transition-colors hover:bg-zinc-200"
            >
              <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" aria-hidden>
                <path
                  fill="#EA4335"
                  d="M12 5.04c1.62 0 3.06.56 4.2 1.64l3.12-3.12C17.46 1.8 14.96.75 12 .75 7.62.75 3.84 3.27 2.06 6.82l3.66 2.84C6.6 7.02 9.05 5.04 12 5.04Z"
                />
                <path
                  fill="#4285F4"
                  d="M23.25 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.32c-.27 1.48-1.11 2.72-2.37 3.56l3.62 2.81c2.12-1.96 3.68-4.85 3.68-8.61Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.73 14.14a6.9 6.9 0 0 1 0-4.28L2.06 7.02a11.26 11.26 0 0 0 0 10.06l3.67-2.94Z"
                />
                <path
                  fill="#34A853"
                  d="M12 23.25c3.04 0 5.6-1 7.46-2.72l-3.62-2.81c-1 .68-2.29 1.08-3.84 1.08-2.95 0-5.4-1.98-6.28-4.62l-3.66 2.94c1.78 3.55 5.56 6.13 9.94 6.13Z"
                />
              </svg>
              Lanjutkan dengan Google
            </button>
          </div>
        ) : (
          <EmptyState
            title="Supabase belum dikonfigurasi"
            hint="Set NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_ANON_KEY di .env.local, lalu aktifkan provider Google di Supabase Dashboard → Authentication → Providers."
          />
        )}
      </Card>
      {!configured ? null : (
        <div className="mt-4">
          <Notice tone="info">
            Belum punya akses Google di project Supabase? Tambahkan domain aplikasi ini di
            Supabase → Authentication → URL Configuration → Redirect URLs.{" "}
            <Link href="/dashboard" className="text-accent underline underline-offset-2">
              Kembali ke dashboard
            </Link>
          </Notice>
        </div>
      )}
    </div>
  );
}
