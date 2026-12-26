import "server-only";
import { cookies, headers } from "next/headers";
import { cache } from "react";
import type { Listed, Lists } from "../landing/cards";
import { Status, backing, least, places, placesLeft, quote, usd, type OrderFacts } from "../ui/facts";
import { isArt } from "../ui/flat";
import { guessCurrency, isCurrency, type Currency } from "../ui/money";
import { day } from "../ui/when";
import { getOrders } from "./chain";
import { sql } from "./db";
import { photoUrl } from "./photos";
import { signedIn } from "./session";

export interface Person { address: string; name: string; look: string; currency: Currency; /** What refunds are changed to when they collect them. */ receive: Currency }

export const getCurrency = cache(async (): Promise<Currency> => {
  const chosen = (await cookies()).get("kachee-currency")?.value;
  return isCurrency(chosen) ? chosen : guessCurrency((await headers()).get("accept-language") ?? "");
});

export const personAt = cache(async (address: string): Promise<(Person & { since: Date }) | null> => {
  const [row] = await sql`select address, name, look, currency, receive, created_at as since from people where address = ${address}`;
  return (row as (Person & { since: Date }) | undefined) ?? null;
});

/**
 * Who is looking. The cookie is only a hint for showing public facts from the
 * chain. Anything private or written asks for `signedIn` instead.
 */
export const viewer = cache(async (): Promise<Person | null> => {
  const hint = (await cookies()).get("kachee-person")?.value;
  const address = (await signedIn()) ?? (hint && /^[CG][A-Z2-7]{55}$/.test(hint) ? hint : null);
  return address ? personAt(address) : null;
});

const pattern = (query: string) => `%${query.trim().replace(/[\\%_]/g, "\\$&")}%`;
const picture = (row: Record<string, any>) => ({
  art: isArt(row.art) ? row.art : null,
  photo: isArt(row.art) ? null : (row.photo ?? row.photos?.[0]) ? photoUrl(row.photo ?? row.photos[0]) : null,
});

export function listed(row: Record<string, any>, facts: OrderFacts): Listed {
  // With several items, the card shows the cheapest one that is left.
  const options = facts.items.map((_, i) => facts.items.map((__, k) => (k === i ? 1 : 0)));
  const available = options.filter((_, i) => facts.items[i].max > facts.sold[i]);
  const one = (available.length ? available : options).sort((a, b) => quote(facts, a).total - quote(facts, b).total)[0];
  return {
    id: String(row.id), tab: "open", title: row.title, short: row.short ?? row.title, city: row.city, ...picture(row),
    left: placesLeft(facts), of: places(facts), total: usd(quote(facts, one).total), least: usd(least(facts, one)), by: row.by ?? "the organiser",
  };
}

export async function openOrders(query = "", most = 24, withArt = false): Promise<{ list: Listed[]; more: boolean }> {
  const enough = Math.max(most, withArt ? 60 : 24); // sorted by how full they are before the list is cut
  const rows = await sql`
    select o.*, i.name as short, r.name as by from orders o join people r on r.address = o.organiser
    left join order_items i on i.order_id = o.id and i.position = 0
    where not o.hidden and o.join_deadline > now() and (not ${withArt} or o.art is not null)
      and (o.title ilike ${pattern(query)} or o.city ilike ${pattern(query)}
        or exists (select 1 from order_items x where x.order_id = o.id and x.name ilike ${pattern(query)}))
    order by date(o.join_deadline), o.id limit ${enough + 1}`;
  const facts = await getOrders(rows.map((row) => String(row.id)));
  const list = rows.slice(0, enough).flatMap((row) => {
    const order = facts.get(String(row.id));
    return order?.status === Status.Open ? [listed(row, order)] : [];
  });
  // Closing on the same day: the fullest first.
  const closes = new Map(rows.map((row) => [String(row.id), day(facts.get(String(row.id))?.deadline ?? 0)]));
  list.sort((a, b) => (closes.get(a.id) === closes.get(b.id) ? a.left! - b.left! : 0));
  // The home page has three places, so full orders only fill the ones left over.
  if (withArt) list.sort((a, b) => Number(!a.left) - Number(!b.left));
  return { list: list.slice(0, most), more: rows.length > most };
}

/** Orders that closed with enough fans and still need backers for the deposit. */
export async function waitingForBackers() {
  const rows = await sql`
    select o.*, i.name as short from orders o left join order_items i on i.order_id = o.id and i.position = 0
    where not o.hidden and o.join_deadline <= now() and o.join_deadline > now() - interval '60 days'
    order by o.join_deadline desc limit 60`;
  const facts = await getOrders(rows.map((row) => String(row.id))), now = Math.floor(Date.now() / 1000);
  return rows.flatMap((row) => {
    const order = facts.get(String(row.id)), room = order && backing(order, [], now);
    return room ? [{ card: listed(row, order), most: room.most, until: order.lockUntil }] : [];
  });
}

const things = (rows: Record<string, any>[], tab: "soon" | "want"): Listed[] => rows.map((row) => ({
  id: String(row.id), tab, title: row.title, short: row.title, city: row.city, ...picture(row),
  opens: row.opens_on ? day(row.opens_on) : undefined, wants: row.wants, mine: row.mine,
}));

export async function comingUp(query = "", most = 24, me = "", withArt = false) {
  const rows = await sql`
    select r.id, r.title, r.city, r.art, r.photos, extract(epoch from r.opens_on)::int as opens_on, r.organiser,
      count(w.person)::int as wants, coalesce(bool_or(w.person = ${me}), false) as mine
    from releases r left join wants w on w.kind = 'release' and w.thing_id = r.id
    where not r.hidden and r.order_id is null and (not ${withArt} or r.art is not null)
      and (r.title ilike ${pattern(query)} or r.city ilike ${pattern(query)})
    group by r.id order by wants desc, r.id limit ${most + 1}`;
  return { list: things(rows.slice(0, most), "soon"), more: rows.length > most, rows };
}

export async function wantedThings(query = "", most = 24, me = "", withArt = false) {
  const rows = await sql`
    select t.id, t.title, t.city, t.art, t.photo, count(w.person)::int as wants, coalesce(bool_or(w.person = ${me}), false) as mine
    from wanted t left join wants w on w.kind = 'wanted' and w.thing_id = t.id
    where not t.hidden and t.order_id is null and (not ${withArt} or t.art is not null)
      and (t.title ilike ${pattern(query)} or t.city ilike ${pattern(query)})
    group by t.id order by wants desc, t.id limit ${most + 1}`;
  return { list: things(rows.slice(0, most), "want"), more: rows.length > most };
}

/** The landing page: three of each with a drawn stand, and everything the search looks through. */
export async function landing(me = ""): Promise<{ lists: Lists; all: Listed[] }> {
  const [open, soon, want, allOpen, allSoon, allWant] = await Promise.all([
    openOrders("", 3, true), comingUp("", 3, me, true), wantedThings("", 3, me, true),
    openOrders("", 60), comingUp("", 40, me), wantedThings("", 60, me),
  ]);
  const first = new Set(open.list.map((o) => o.id));
  return {
    lists: { open: open.list, soon: soon.list, want: want.list },
    all: [...open.list, ...allOpen.list.filter((o) => !first.has(o.id)), ...allSoon.list, ...allWant.list],
  };
}
