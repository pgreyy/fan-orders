import { createHash } from "node:crypto";
import { fresh } from "@/server/chain";
import { sql } from "@/server/db";
import { Refused, limit, orderId, route, text } from "@/server/limits";
import { mustBeSignedIn } from "@/server/session";
import { sync, tell } from "@/server/sync";

/** Couriers and numbers in readable form. Each must match the hash the organiser put on the chain. */
export const POST = route<{ params: Promise<{ id: string }> }>(async (request, { params }) => {
  await limit("parcels", 20);
  const person = await mustBeSignedIn(), id = orderId((await params).id);
  const { list } = await request.json();
  const [[order], fans, [row]] = await Promise.all([
    fresh.orders([id]), fresh.fans(id), sql`select title from orders where id = ${id}`]);
  if (order?.organiser !== person || !row || !Array.isArray(list) || list.length > 20) throw new Refused("Not allowed.", 403);
  const saved: string[] = [];
  for (const entry of list) {
    const carrier = text(entry.carrier, 40), number = text(entry.number, 60), fan = String(entry.fan);
    const sha = createHash("sha256").update(`${carrier}|${number}|${id}|${fan}`).digest("hex");
    if (fans.find((f) => f.address === fan)?.trackingHash !== sha) continue;
    await sql`insert into parcels (order_id, person, carrier, number) values (${id}, ${fan}, ${carrier}, ${number})
      on conflict (order_id, person) do update set carrier = excluded.carrier, number = excluded.number`;
    saved.push(fan);
  }
  if (saved.length !== list.length) throw new Refused("Some numbers aren't recorded yet. Try again.", 409);
  await tell(saved, `Your parcel from ${row.title} was posted`, `/orders/${id}`);
  await sync(id);
});
