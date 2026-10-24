import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";

export type IdxEnvelope<T> = {
  schema: string;
  provider?: string;
  fetched_at?: string;
  cached?: boolean;
  stale?: boolean;
  warnings?: string[];
  data: T;
};

const wrapper = join(process.cwd(), "node_modules", "ihsg-cli", "npm", "bin", "idx.js");

/** Panggil binary idx (fzn0x/idx) dengan output JSON. */
export function idx<T>(args: string[], timeoutSec = 120): IdxEnvelope<T> {
  if (!existsSync(wrapper)) {
    throw new Error(`Wrapper idx tidak ditemukan di ${wrapper}. Jalankan npm install.`);
  }
  const r = spawnSync(process.execPath, [wrapper, ...args, "-o", "json"], {
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
    timeout: timeoutSec * 1000,
  });
  if (r.error) throw r.error;
  const stdout = (r.stdout ?? "").trim();
  if (r.status !== 0 || !stdout.startsWith("{")) {
    throw new Error(
      `idx ${args.join(" ")} gagal (exit ${r.status}): ${(r.stderr || stdout).slice(0, 400)}`,
    );
  }
  return JSON.parse(stdout) as IdxEnvelope<T>;
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
