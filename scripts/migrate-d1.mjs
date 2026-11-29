#!/usr/bin/env node
/**
 * Auto-applies any functions/catalyst/_migrations/*.sql file the remote D1
 * database hasn't seen yet, tracked in a _migrations table so each file runs
 * exactly once across all future deploys. Runs as part of `npm run build`,
 * which Cloudflare Pages invokes on every deploy.
 *
 * Deliberately NEVER fails the build: with no CLOUDFLARE_API_TOKEN configured
 * (the one-time setup step), or if D1 is briefly unreachable, this just logs
 * and exits 0 — the site deploys exactly as it would without this script,
 * and the manual `npm run migrate:remote:000N` commands still work as a
 * fallback.
 */
import { readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB = "catalyst-db";
const MIGRATIONS_DIR = path.join(__dirname, "..", "functions", "catalyst", "_migrations");
// Not a secret — Cloudflare account IDs are public-ish identifiers. This
// can't live in wrangler.toml instead: Pages' config schema rejects a
// top-level "account_id" key there (that field is Workers-only), so a
// narrowly-scoped API token that can't list accounts needs it here.
const ACCOUNT_ID = "68bc07c376290d2458577c577233ae8c";

function run(args) {
  return spawnSync("npx", ["wrangler", "d1", "execute", DB, "--remote", ...args], {
    encoding: "utf8",
    env: { ...process.env, CLOUDFLARE_ACCOUNT_ID: process.env.CLOUDFLARE_ACCOUNT_ID || ACCOUNT_ID },
  });
}

function main() {
  if (!process.env.CLOUDFLARE_API_TOKEN) {
    console.log("[migrate] CLOUDFLARE_API_TOKEN not set — skipping auto-migration for this build.");
    console.log("[migrate] One-time setup: add it under Pages project Settings > Environment variables.");
    return;
  }

  const ensureTable = run([
    "--command",
    "CREATE TABLE IF NOT EXISTS _migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')))",
  ]);
  if (ensureTable.status !== 0) {
    console.warn("[migrate] Could not reach D1 — skipping auto-migration for this build.");
    if (ensureTable.stderr) console.warn(ensureTable.stderr);
    return;
  }

  let applied = new Set();
  const list = run(["--command", "SELECT name FROM _migrations", "--json"]);
  if (list.status === 0) {
    try {
      const rows = JSON.parse(list.stdout)[0]?.results ?? [];
      applied = new Set(rows.map((r) => r.name));
    } catch {
      console.warn("[migrate] Could not parse the applied-migrations list — proceeding cautiously.");
    }
  }

  const files = readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  const pending = files.filter((f) => !applied.has(f));
  if (pending.length === 0) {
    console.log("[migrate] No pending migrations.");
    return;
  }

  for (const file of pending) {
    console.log(`[migrate] Applying ${file}...`);
    const exec = run(["--file", path.join(MIGRATIONS_DIR, file)]);
    if (exec.status !== 0) {
      // Several migrations were run by hand against the live DB before this
      // script existed, so the fresh _migrations table doesn't know about
      // them yet. Re-running one now fails because its effect is already
      // there (not because anything is actually wrong) — treat that as
      // already-applied and keep going instead of blocking every later
      // migration behind it.
      const alreadyApplied = /duplicate column name|already exists/i.test(exec.stderr || "");
      if (alreadyApplied) {
        console.warn(`[migrate] ${file} looks already applied by hand — marking it done and continuing.`);
      } else {
        console.error(`[migrate] FAILED applying ${file} — stopping here; later migrations skipped this build.`);
        if (exec.stderr) console.error(exec.stderr);
        return;
      }
    }
    const record = run(["--command", `INSERT INTO _migrations (name) VALUES ('${file.replace(/'/g, "''")}')`]);
    if (record.status !== 0) {
      console.error(`[migrate] Applied ${file} but couldn't record it — it'll be retried next build and fail with a "duplicate column" error. If that happens, run once: wrangler d1 execute ${DB} --remote --command "INSERT INTO _migrations (name) VALUES ('${file}')"`);
    } else {
      console.log(`[migrate] ${file} applied.`);
    }
  }
}

try {
  main();
} catch (err) {
  console.error("[migrate] Unexpected error — continuing with the rest of the deploy anyway:", err);
}
