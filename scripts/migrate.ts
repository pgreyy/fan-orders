/** Applies the files in web/db/ that have not been applied yet, in order. */
import { readFileSync, readdirSync } from "node:fs";
import type { NeonQueryFunction } from "@neondatabase/serverless";

export async function migrate(sql: NeonQueryFunction<false, false>) {
  await sql`create table if not exists migrations (name text primary key, applied_at timestamptz not null default now())`;
  const done = new Set((await sql`select name from migrations`).map((row) => row.name));
  for (const name of readdirSync("web/db").filter((file) => file.endsWith(".sql")).sort()) {
    if (done.has(name)) continue;
    const text = readFileSync(`web/db/${name}`, "utf8").replace(/^\s*--.*$/gm, "");
    const statements = text.split(/;\s*$/m).map((part) => part.trim()).filter(Boolean);
    await sql.transaction([
      ...statements.map((statement) => sql.query(statement)),
      sql`insert into migrations (name) values (${name})`,
    ]);
    console.log(`Database: applied ${name}`);
  }
}
