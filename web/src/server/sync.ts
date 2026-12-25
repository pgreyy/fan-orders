import "server-only";
import { Status, Parcel, usd } from "../ui/facts";
import { round } from "../ui/money";
import { forget, fresh } from "./chain";
import { sql } from "./db";

export async function tell(people: string[], body: string, href: string) {
  if (!people.length) return;
  await sql`insert into news (person, body, href)
    select p, ${body}, ${href} from unnest(${people}::text[]) p
    where exists (select 1 from people where address = p)
      and not exists (select 1 from news n where n.person = p and n.body = ${body} and n.href = ${href} and n.created_at > now() - interval '1 minute')`;
}

/** Brings the site's copy of an order in line with the contract. Anyone may ask for it, any number of times. */
export async function sync(id: string) {
  const [[order], fans, [row]] = await Promise.all([
    fresh.orders([id]), fresh.fans(id), sql`select title from orders where id = ${id}`]);
  if (!order || !row) return null;
  const inside = fans.map((fan) => fan.address);
  await sql`insert into members (order_id, person) select ${id}, p.address from people p
    where p.address = any(${inside}::text[]) on conflict do nothing`;
  await sql`delete from members where order_id = ${id} and not person = any(${inside}::text[])`;
  const over = order.status === Status.Closed || order.status === Status.Refunded;
  await sql`delete from addresses where order_id = ${id} and (${over} or (not person = any(${inside}::text[]) and ${order.status !== Status.Open}))`;
  for (const fan of fans) {
    if (!fan.refunded || (fan.parcel !== Parcel.Refunded && fan.parcel !== Parcel.Lapsed)) continue;
    const href = `/orders/${id}`, body = `You got ${round(usd(fan.refunded), "USD")} back from ${row.title}`;
    await sql`insert into news (person, body, href) select ${fan.address}, ${body}, ${href}
      where exists (select 1 from people where address = ${fan.address} and not seeded)
        and not exists (select 1 from news where person = ${fan.address} and body = ${body} and href = ${href})`;
  }
  forget(id, [order.organiser]);
  return { order, fans };
}
