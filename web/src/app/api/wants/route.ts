import { sql } from "@/server/db";
import { Refused, limit, orderId, route } from "@/server/limits";
import { mustBeSignedIn } from "@/server/session";

export const POST = route(async (request) => {
  await limit("wants", 60);
  const person = await mustBeSignedIn();
  const { kind, id, on } = await request.json();
  const thing = orderId(id);
  const [found] = kind === "release" ? await sql`select 1 from releases where id = ${thing} and not hidden`
    : kind === "wanted" ? await sql`select 1 from wanted where id = ${thing} and not hidden` : [];
  if (!found) throw new Refused("That isn't listed any more.", 404);
  if (on) await sql`insert into wants (kind, thing_id, person) values (${kind}, ${thing}, ${person}) on conflict do nothing`;
  else await sql`delete from wants where kind = ${kind} and thing_id = ${thing} and person = ${person}`;
  const [{ count }] = await sql`select count(*)::int as count from wants where kind = ${kind} and thing_id = ${thing}`;
  return { count };
});
