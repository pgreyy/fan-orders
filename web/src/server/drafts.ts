import "server-only";
import { Refused, text } from "./limits";
import { isPublicPhoto } from "./photos";

/** The parts of an order the chain does not hold. */
export interface Page { title: string; city: string; link: string | null; photos: string[]; items: string[] }

export function readPage(body: any): Page {
  const photos = Array.isArray(body.photos) ? body.photos : [];
  if (photos.length > 4 || !photos.every(isPublicPhoto)) throw new Refused("Add the photos again.");
  const items = Array.isArray(body.items) ? body.items : [];
  if (!items.length || items.length > 8) throw new Refused("Add between 1 and 8 items.");
  let link: string | null = null;
  if (body.link) {
    link = text(body.link, 500);
    if (!URL.canParse(link) || new URL(link).protocol !== "https:") throw new Refused("The shop link has to start with https://");
  }
  return { title: text(body.title, 60), city: text(body.city, 40), link, photos, items: items.map((name: unknown) => text(name, 60)) };
}
