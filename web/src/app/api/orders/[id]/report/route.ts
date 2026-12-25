import { fresh } from "@/server/chain";
import { sql } from "@/server/db";
import { Refused, limit, orderId, route, text } from "@/server/limits";
import { mustBeSignedIn } from "@/server/session";
import { tell } from "@/server/sync";

export const POST = route<{ params: Promise<{ id: string }> }>(async (request, { params }) => {
  await limit("report", 10);
  const person = await mustBeSignedIn(), id = orderId((await params).id);
  const { reason, file } = await request.json();
  const [part] = await fresh.parts(person, [id]);
  const inFolder = new RegExp(`^priv/${id}/report/[0-9a-f-]+\\.(webp|mp4|mov|webm)$`);
  if (!part || (file && !inFolder.test(String(file)))) throw new Refused("Not allowed.", 403);
  const [order] = await sql`select organiser, title from orders where id = ${id}`;
  if (!order) throw new Refused("There is no such order.", 404);
  await sql`insert into posts (order_id, kind, person, body, file) values (${id}, 'report', ${person}, ${text(reason, 1000)}, ${file ?? null})`;
  await tell([order.organiser], `A fan reported a problem with ${order.title}`, `/orders/${id}/manage`);
});
