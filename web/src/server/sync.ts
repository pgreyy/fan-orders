import "server-only";
import { Status, Parcel, canFinish, usd, vanished, type BackerFacts, type OrderFacts } from "../ui/facts";
import { price, round } from "../ui/money";
import { forget, fresh } from "./chain";
import { sql } from "./db";
import { finishOrder } from "./keys";

export async function tell(people: string[], body: string, href: string) {
  if (!people.length) return;
  await sql`insert into news (person, body, href)
    select p, ${body}, ${href} from unnest(${people}::text[]) p
    where exists (select 1 from people where address = p)
      and not exists (select 1 from news n where n.person = p and n.body = ${body} and n.href = ${href} and n.created_at > now() - interval '1 minute')`;
}

/** What a backer reads when the order is over. */
function backerNews(order: OrderFacts, { amount, paid }: BackerFacts, title: string) {
  const cash = (units: number) => price(usd(units), "USD");
  if (order.status === Status.Refunded) return `You got all ${cash(paid)} back from backing ${title}. The order didn't go ahead.`;
  if (paid >= amount) return `You got ${cash(paid)} from backing ${title}. That's ${cash(paid - amount)} more than you put in.`;
  return `The organiser of ${title} vanished. ${paid ? `You lost ${cash(amount - paid)} of the ${cash(amount)} you put in and got ${cash(paid)} back.` : `You lost all ${cash(amount)} you put in.`}`;
}

/** Brings the site's copy of an order in line with the contract. Anyone may ask for it, any number of times. */
export async function sync(id: string) {
  let [[order], fans, [backers], [row]] = await Promise.all([
    fresh.orders([id]), fresh.fans(id), fresh.backers([id]), sql`select title from orders where id = ${id}`]);
  if (!order || !row) return null;
  // The organiser is gone, so nobody else would press the button that pays the backers what is left.
  if (backers.length && vanished(order) && canFinish(order)) {
    await finishOrder(id).catch((error) => console.error("Could not finish order", id, error));
    const [[again], [list]] = await Promise.all([fresh.orders([id]), fresh.backers([id])]);
    if (again) [order, backers] = [again, list];
  }
  if (backers.length) await sql`insert into backers (order_id, person) select ${id}, p.address from people p
    where p.address = any(${backers.map((backer) => backer.address)}::text[]) on conflict do nothing`;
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
  for (const backer of over ? backers : []) {
    const href = `/orders/${id}`, body = backerNews(order, backer, row.title);
    await sql`insert into news (person, body, href) select ${backer.address}, ${body}, ${href}
      where exists (select 1 from people where address = ${backer.address} and not seeded)
        and not exists (select 1 from news where person = ${backer.address} and body = ${body} and href = ${href})`;
  }
  forget(id, [order.organiser]);
  return { order, fans };
}
