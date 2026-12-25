import { sql } from "@/server/db";
import { Refused, limit, route, text } from "@/server/limits";
import { isPublicPhoto } from "@/server/photos";
import { mustBeSignedIn } from "@/server/session";

export const POST = route(async (request) => {
  await limit("wanted", 10);
  const person = await mustBeSignedIn();
  const body = await request.json();
  const title = text(body.title, 60), city = text(body.city ?? "", 40, 0);
  if (body.photo && !isPublicPhoto(body.photo)) throw new Refused("Add the photo again.");
  const [same] = await sql`select id from wanted where lower(title) = lower(${title}) and not hidden and order_id is null`;
  const id = same?.id ?? (await sql`insert into wanted (title, city, photo, added_by)
    values (${title}, ${city}, ${body.photo ?? null}, ${person}) returning id`)[0].id;
  await sql`insert into wants (kind, thing_id, person) values ('wanted', ${id}, ${person}) on conflict do nothing`;
  return { id: String(id) };
});
