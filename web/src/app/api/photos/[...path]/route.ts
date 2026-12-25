import { sql } from "@/server/db";
import { isPublicPhoto, openPhoto } from "@/server/photos";
import { signedIn } from "@/server/session";

/** Receipts and box photos are for people in that order. Reports are for the fan and the organiser. */
async function mayOpen(path: string) {
  if (isPublicPhoto(path)) return true;
  const match = /^priv\/(\d{1,15})\/(receipt|box|report)\/[0-9a-f-]+\.(webp|mp4|mov|webm)$/.exec(path);
  const person = match && await signedIn();
  if (!person) return false;
  const [order] = await sql`select organiser from orders where id = ${match[1]}`;
  if (order?.organiser === person) return true;
  const [row] = match[2] === "report"
    ? await sql`select 1 from posts where file = ${path} and kind = 'report' and person = ${person}`
    : await sql`select 1 from members where order_id = ${match[1]} and person = ${person}`;
  return !!row;
}

export async function GET(_: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const path = (await params).path.join("/");
  const file = await mayOpen(path) ? await openPhoto(path).catch(() => null) : null;
  if (file?.statusCode !== 200) return new Response("Not found", { status: 404 });
  return new Response(file.stream, { headers: {
    "content-type": file.blob.contentType,
    "x-content-type-options": "nosniff",
    "content-security-policy": "default-src 'none'",
    "cache-control": isPublicPhoto(path) ? "public, max-age=31536000, immutable" : "private, no-store",
  } });
}
