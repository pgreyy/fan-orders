import "server-only";
import { createHmac } from "node:crypto";
import { headers } from "next/headers";
import { sql } from "./db";

export class Refused extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}

/** A keyed hash, so the table never holds an internet address. */
async function visitor() {
  const list = await headers();
  const ip = list.get("x-real-ip") ?? list.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
  return createHmac("sha256", process.env.SESSION_SECRET!).update(ip).digest("hex").slice(0, 32);
}

/** Counts a request and refuses it when the visitor made too many in this window. */
export async function limit(name: string, most: number, seconds = 60) {
  const [row] = await sql`
    insert into limits (key) values (${`${name}:${await visitor()}`})
    on conflict (key) do update set
      hits = case when limits.window_start < now() - make_interval(secs => ${seconds}) then 1 else limits.hits + 1 end,
      window_start = case when limits.window_start < now() - make_interval(secs => ${seconds}) then now() else limits.window_start end
    returning hits`;
  if (row.hits > most) throw new Refused("That was a lot at once. Wait a minute and try again.", 429);
}

/** Only pages of this site may post. */
export async function ownOrigin() {
  const list = await headers();
  const origin = list.get("origin");
  const allowed = [process.env.NEXT_PUBLIC_SITE_URL, process.env.VERCEL_URL && `https://${process.env.VERCEL_URL}`];
  if (!origin || !allowed.includes(origin)) throw new Refused("Not allowed.", 403);
}

/** Wraps a route: checks the origin and turns refusals into plain answers. */
export const route = <C>(handler: (request: Request, context: C) => Promise<unknown>) =>
  async (request: Request, context: C) => {
    try {
      if (request.method !== "GET") await ownOrigin();
      const answer = await handler(request, context);
      return answer instanceof Response ? answer : Response.json(answer ?? { ok: true });
    } catch (error) {
      if (error instanceof Refused) return Response.json({ error: error.message }, { status: error.status });
      console.error(error);
      return Response.json({ error: "That didn't go through. Try again." }, { status: 500 });
    }
  };

/** Reads a text field, trimmed and with a length limit. */
export function text(value: unknown, most: number, least = 1): string {
  const clean = typeof value === "string" ? value.normalize("NFC").replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, "").trim() : "";
  if (clean.length < least || [...clean].length > most) throw new Refused("Check what you typed and try again.");
  return clean;
}
export function orderId(value: unknown): string {
  if (typeof value !== "string" || !/^[1-9]\d{0,14}$/.test(value)) throw new Refused("There is no such order.", 404);
  return value;
}
