import "server-only";
import { cache } from "react";
import { getBackers, getFans, getOrder, getRecord } from "./chain";
import { sql } from "./db";
import { photoUrl } from "./photos";
import { personAt } from "./queries";
import { isArt } from "../ui/flat";

export interface Post {
  id: string; kind: string; person: string; name: string; look: string; body: string; file: string | null;
  answer: string | null; at: number;
}

/** An order's page: words and photos from the database, everything else from the contract. */
export const loadOrder = cache(async (id: string) => {
  if (!/^[1-9]\d{0,14}$/.test(id)) return null;
  const [[row], facts] = await Promise.all([sql`select * from orders where id = ${id}`, getOrder(id)]);
  if (!row || !facts) return null;
  const [items, fans, organiser, record, backers] = await Promise.all([
    sql`select name from order_items where order_id = ${id} order by position`,
    getFans(id), personAt(facts.organiser), getRecord(facts.organiser), getBackers(id)]);
  const people = backers.length ? await sql`select address, name, look from people where address = any(${backers.map((backer) => backer.address)}::text[])` : [];
  return {
    id, title: row.title as string, city: row.city as string, link: row.link as string | null,
    art: isArt(row.art) ? row.art : null, photos: (row.photos as string[]).map(photoUrl),
    items: items.map((item) => item.name as string), facts, fans, record,
    backers: backers.map((backer) => {
      const person = people.find((p) => p.address === backer.address);
      return { ...backer, name: (person?.name as string | undefined) ?? "A backer", look: (person?.look as string | undefined) ?? "you" };
    }),
    organiser: { address: facts.organiser, name: organiser?.name ?? "The organiser", look: organiser?.look ?? "you" },
    voice: voice(organiser?.look, row.seeded),
  };
});
export type LoadedOrder = NonNullable<Awaited<ReturnType<typeof loadOrder>>>;

/** The organisers of the starting orders are written as she or he. Everyone else is "they". */
export interface Voice { they: string; They: string; their: string; theyre: string; has: string; vanishes: string; gets: string }
function voice(look: string | undefined, story: boolean): Voice {
  if (!story) return { they: "they", They: "They", their: "their", theyre: "They're", has: "have", vanishes: "vanish", gets: "get" };
  return look === "f15" || look === "f33"
    ? { they: "he", They: "He", their: "his", theyre: "He's", has: "has", vanishes: "vanishes", gets: "gets" }
    : { they: "she", They: "She", their: "her", theyre: "She's", has: "has", vanishes: "vanishes", gets: "gets" };
}

export async function posts(id: string, kinds: string[]): Promise<Post[]> {
  const rows = await sql`
    select p.*, w.name, w.look, extract(epoch from p.created_at)::int as at from posts p join people w on w.address = p.person
    where p.order_id = ${id} and p.kind = any(${kinds}::text[]) order by p.created_at desc limit 100`;
  return rows.map((row) => ({
    id: String(row.id), kind: row.kind, person: row.person, name: row.name, look: row.look, body: row.body,
    file: row.file ? photoUrl(row.file) : null, answer: row.answer, at: row.at,
  }));
}
