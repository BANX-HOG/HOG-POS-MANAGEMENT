// Aplica en orden las migraciones SQL de packages/db/migrations que aún no se han aplicado.
import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import pg from "pg";

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "migrations");
const url = process.env.DATABASE_URL ?? "postgres://hog:hog@localhost:5432/hog_pos";
const client = new pg.Client({ connectionString: url });
await client.connect();
await client.query("CREATE TABLE IF NOT EXISTS _migraciones (nombre text PRIMARY KEY, aplicada_en timestamptz NOT NULL DEFAULT now())");
const { rows } = await client.query("SELECT nombre FROM _migraciones");
const hechas = new Set(rows.map((r) => r.nombre));
for (const archivo of (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort()) {
  if (hechas.has(archivo)) continue;
  const sql = await readFile(path.join(dir, archivo), "utf8");
  await client.query("BEGIN");
  try {
    await client.query(sql);
    await client.query("INSERT INTO _migraciones (nombre) VALUES ($1)", [archivo]);
    await client.query("COMMIT");
    console.log(`Aplicada: ${archivo}`);
  } catch (err) {
    await client.query("ROLLBACK");
    console.error(`Falló ${archivo}:`, err.message);
    process.exit(1);
  }
}
await client.end();
