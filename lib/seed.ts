import crypto from "crypto";
import zlib from "zlib";
import type { PoolClient } from "pg";
import { importParsed } from "./importer";
import type { ParsedWorkbook } from "./workbook";
import { SEEDS } from "./seed-data";

/**
 * One-time loading of workbook years that were prepared outside the app.
 * Each seed is gzip + AES-256-GCM encrypted with a key derived from SESSION_SECRET,
 * so the repository only ever holds ciphertext. A seed is applied once (tracked in seed_log)
 * and never overwrites a year that already has data in the database.
 */
export function seedKey(secret: string) {
  return crypto.createHash("sha256").update("rm-seed-v1:" + secret).digest();
}

export function decryptSeed(b64: string, secret: string): ParsedWorkbook {
  const buf = Buffer.from(b64, "base64");
  const iv = buf.subarray(0, 12);
  const tag = buf.subarray(12, 28);
  const data = buf.subarray(28);
  const d = crypto.createDecipheriv("aes-256-gcm", seedKey(secret), iv);
  d.setAuthTag(tag);
  const plain = Buffer.concat([d.update(data), d.final()]);
  return JSON.parse(zlib.gunzipSync(plain).toString("utf8"));
}

export function encryptSeed(p: ParsedWorkbook, secret: string) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", seedKey(secret), iv);
  const data = Buffer.concat([c.update(zlib.gzipSync(JSON.stringify(p))), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), data]).toString("base64");
}

export async function applySeeds(client: PoolClient) {
  const secret = process.env.SESSION_SECRET;
  if (!secret || !SEEDS.length) return;
  await client.query(`CREATE TABLE IF NOT EXISTS seed_log (name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now(), note TEXT NOT NULL DEFAULT '')`);
  for (const seed of SEEDS) {
    try {
      await client.query("BEGIN");
      await client.query("SELECT pg_advisory_xact_lock(724520)");
      const done = await client.query(`SELECT 1 FROM seed_log WHERE name=$1`, [seed.name]);
      if (done.rowCount) {
        await client.query("COMMIT");
        continue;
      }
      const p = decryptSeed(seed.data, secret);
      const has = await client.query(`SELECT 1 FROM monthly WHERE year=$1 LIMIT 1`, [p.year]);
      let note = "skipped: year already had data";
      if (!has.rowCount) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        await importParsed(p, async (text: string, params: unknown[] = []) => (await client.query(text, params)).rows as any[]);
        note = `imported ${p.year}`;
      }
      await client.query(`INSERT INTO seed_log (name, note) VALUES ($1,$2)`, [seed.name, note]);
      await client.query("COMMIT");
      console.log(`[seed] ${seed.name}: ${note}`);
    } catch (e) {
      await client.query("ROLLBACK").catch(() => {});
      console.error(`[seed] ${seed.name} failed:`, (e as Error).message);
    }
  }
}
