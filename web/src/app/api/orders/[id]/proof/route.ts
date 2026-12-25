import { fresh } from "@/server/chain";
import { sql } from "@/server/db";
import { confirmBox } from "@/server/keys";
import { Refused, limit, orderId, route } from "@/server/limits";
import { mustBeSignedIn } from "@/server/session";
import { sync } from "@/server/sync";

export const maxDuration = 60;

/** Files the receipt or box photo whose hash is on the chain. A box is then confirmed automatically. */
export const POST = route<{ params: Promise<{ id: string }> }>(async (request, { params }) => {
  await limit("proof", 10);
  const person = await mustBeSignedIn(), id = orderId((await params).id);
  const { path } = await request.json();
  const [, folder, kind, sha256] = /^priv\/(\d{1,15})\/(receipt|box)\/([0-9a-f]{64})\.webp$/.exec(String(path)) ?? [];
  const [order] = await fresh.orders([id]);
  if (folder !== id || order?.organiser !== person) throw new Refused("Not allowed.", 403);
  if ((kind === "box" ? order.boxPhoto : order.receipt) !== sha256) throw new Refused("The photo isn't recorded yet. Try again.", 409);
  await sql`insert into posts (order_id, kind, person, file, sha256) select ${id}, ${kind}, ${person}, ${path}, ${sha256}
    where not exists (select 1 from posts where order_id = ${id} and file = ${path})`;
  if (kind === "box" && !order.boxConfirmed) await confirmBox(id);
  await sync(id);
});
