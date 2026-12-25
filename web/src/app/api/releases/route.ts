import { sql } from "@/server/db";
import { readPage } from "@/server/drafts";
import { Refused, limit, route } from "@/server/limits";
import { mustBeSignedIn } from "@/server/session";

/** "Show it first": listed under Coming up. The contract is not touched yet. */
export const POST = route(async (request) => {
  await limit("releases", 5);
  const person = await mustBeSignedIn();
  const body = await request.json();
  const page = readPage(body);
  const opens = new Date(`${body.opens}T00:00:00Z`);
  if (Number.isNaN(opens.getTime()) || opens.getTime() < Date.now() || opens.getTime() > Date.now() + 365 * 86_400_000) {
    throw new Refused("Pick an opening date after today.");
  }
  const draft = JSON.stringify({ ...page, form: body.form });
  if (draft.length > 10_000) throw new Refused("Check what you typed and try again.");
  const wanted = /^\d{1,15}$/.test(body.wanted ?? "") ? body.wanted : null;
  const [thing] = wanted ? await sql`select art from wanted where id = ${wanted}` : [];
  const [row] = await sql`insert into releases (title, city, art, photos, opens_on, organiser, draft, wanted_id)
    values (${page.title}, ${page.city}, ${page.photos.length ? null : thing?.art ?? null}, ${JSON.stringify(page.photos)},
      ${body.opens}, ${person}, ${draft}, ${wanted}) returning id`;
  return { id: String(row.id) };
});
