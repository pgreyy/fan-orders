import "server-only";
import { neon } from "@neondatabase/serverless";

let client: ReturnType<typeof neon<false, false>> | undefined;
/** Values are always sent apart from the query text. */
export const sql = (strings: TemplateStringsArray, ...values: unknown[]) =>
  (client ??= neon(process.env.DATABASE_URL!))(strings, ...values) as Promise<Record<string, any>[]>;
