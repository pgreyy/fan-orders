import { fresh, forget } from "@/server/chain";
import { sql } from "@/server/db";
import { readPage } from "@/server/drafts";
import { Refused, limit, orderId, route } from "@/server/limits";
import { mustBeSignedIn } from "@/server/session";
import { tell } from "@/server/sync";

/** Saves the page of an order that was just opened, after reading it back from the contract. */
export const POST = route(async (request) => {
  await limit("orders", 10);
  const person = await mustBeSignedIn();
  const body = await request.json();
  const id = orderId(body.id), page = readPage(body);
  const [order] = await fresh.orders([id]);
  if (!order || order.organiser !== person) throw new Refused("We can't see that order yet. Try again.", 409);
  if (order.items.length !== page.items.length) throw new Refused("Check the items and try again.");

  const number = (value: unknown) => (typeof value === "string" && /^\d{1,15}$/.test(value) ? value : null);
  const release = number(body.release);
  const [from] = release ? await sql`select id, art, wanted_id from releases where id = ${release} and organiser = ${person} and order_id is null` : [];
  const wanted = number(body.wanted) ?? from?.wanted_id ?? null;
  const [thing] = wanted ? await sql`select id, art from wanted where id = ${wanted} and order_id is null` : [];
  const art = page.photos.length ? null : from?.art ?? thing?.art ?? "parcel";
  const [made] = await sql`insert into orders (id, organiser, title, city, link, art, photos, join_deadline, release_id, wanted_id)
    values (${id}, ${person}, ${page.title}, ${page.city}, ${page.link}, ${art}, ${JSON.stringify(page.photos)},
      to_timestamp(${order.deadline}), ${from?.id ?? null}, ${thing?.id ?? null}) on conflict (id) do nothing returning id`;
  if (made) {
    await sql`insert into order_items (order_id, position, name)
      select ${id}, i - 1, n from unnest(${page.items}::text[]) with ordinality as t (n, i)`;
    for (const [kind, row] of [["release", from], ["wanted", thing]] as const) {
      if (!row) continue;
      if (kind === "release") await sql`update releases set order_id = ${id} where id = ${row.id}`;
      else await sql`update wanted set order_id = ${id} where id = ${row.id}`;
      const fans = await sql`select person from wants where kind = ${kind} and thing_id = ${row.id} and person <> ${person}`;
      await tell(fans.map((fan) => fan.person), `${page.title} is open. You can join now.`, `/orders/${id}`);
    }
  }
  forget(id, [person]);
  return { id };
});
