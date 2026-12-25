import { sql } from "@/server/db";
import { Refused, limit, orderId, route, text } from "@/server/limits";
import { isPublicPhoto } from "@/server/photos";
import { mustBeSignedIn } from "@/server/session";
import { tell } from "@/server/sync";

export const POST = route<{ params: Promise<{ id: string }> }>(async (request, { params }) => {
  await limit("posts", 12);
  const person = await mustBeSignedIn(), id = orderId((await params).id);
  const [order] = await sql`select organiser, title from orders where id = ${id}`;
  if (!order) throw new Refused("There is no such order.", 404);
  const body = await request.json(), mine = order.organiser === person;

  if (body.kind === "update") {
    if (!mine) throw new Refused("Not allowed.", 403);
    if (body.file && !isPublicPhoto(body.file)) throw new Refused("Add the photo again.");
    await sql`insert into posts (order_id, kind, person, body, file) values (${id}, 'update', ${person}, ${text(body.body, 1000)}, ${body.file ?? null})`;
    const members = await sql`select person from members where order_id = ${id}`;
    await tell(members.map((row) => row.person), `New update on ${order.title}`, `/orders/${id}#updates`);
  } else if (body.kind === "question") {
    if (!(await sql`select 1 from people where address = ${person}`).length) throw new Refused("Make your stand first.", 403);
    await sql`insert into posts (order_id, kind, person, body) values (${id}, 'question', ${person}, ${text(body.body, 300)})`;
    await tell([order.organiser], `New question on ${order.title}`, `/orders/${id}/manage#questions`);
  } else if (body.kind === "answer") {
    if (!mine) throw new Refused("Not allowed.", 403);
    const [row] = await sql`update posts set answer = ${text(body.body, 600)}, answered_at = now()
      where id = ${orderId(body.question)} and order_id = ${id} and kind = 'question' returning person`;
    if (row) await tell([row.person], `Your question on ${order.title} was answered`, `/orders/${id}#questions`);
  } else throw new Refused("Not allowed.", 403);
});
