import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { requireEnv } from "./env";

let client: SupabaseClient | null = null;

export function db(): SupabaseClient {
  if (!client) {
    client = createClient(requireEnv("SUPABASE_URL"), requireEnv("SUPABASE_SERVICE_ROLE_KEY"), {
      auth: { persistSession: false },
    });
  }
  return client;
}

export async function restGet<T>(path: string): Promise<T> {
  const url = process.env.SUPABASE_URL!;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  const res = await fetch(`${url}/rest/v1${path}`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
  });
  if (!res.ok) throw new Error(`REST ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return res.json() as Promise<T>;
}

/** Upsert bertahak (chunk 500 baris). Mengembalikan jumlah baris. */
export async function upsert(
  table: string,
  rows: Record<string, unknown>[],
  onConflict: string,
): Promise<number> {
  if (rows.length === 0) return 0;
  let written = 0;
  for (let i = 0; i < rows.length; i += 500) {
    const chunk = rows.slice(i, i + 500);
    const { error } = await db()
      .from(table)
      .upsert(chunk, { onConflict, ignoreDuplicates: false });
    if (error) throw new Error(`Upsert ${table}: ${error.message}`);
    written += chunk.length;
  }
  return written;
}

export async function logStart(kind: string): Promise<number | null> {
  const { data, error } = await db()
    .from("ingest_log")
    .insert({ kind, ok: false })
    .select("id")
    .single();
  if (error) {
    console.warn(`ingest_log insert: ${error.message}`);
    return null;
  }
  return (data as { id: number } | null)?.id ?? null;
}

export async function logFinish(
  id: number | null,
  ok: boolean,
  rows: number,
  detail?: string,
): Promise<void> {
  if (id == null) return;
  await db().from("ingest_log").update({ ok, rows_written: rows, detail: detail?.slice(0, 500), finished_at: new Date().toISOString() }).eq("id", id);
}
