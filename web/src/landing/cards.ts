import { escape, flat, flatPhoto } from "../ui/flat";
import { atLeast, price, type Currency } from "../ui/money";

export type Tab = "open" | "soon" | "want";
/** One thing that can be joined, waited for or asked for. */
export interface Listed {
  id: string;
  tab: Tab;
  title: string;
  /** Short name of the item, for the search on the first screen. */
  short: string;
  city: string;
  art: string | null;
  photo: string | null;
  /** Open orders only. Dollars. */
  left?: number;
  of?: number;
  total?: number;
  least?: number;
  /** Who runs it. */
  by?: string;
  /** Coming up only: "16 January". */
  opens?: string;
  /** Counted rows. */
  wants?: number;
  mine?: boolean;
}
export type Lists = Record<Tab, Listed[]>;

export const HEAD: Record<Tab, string> = {
  open: "Orders you can join today", soon: "Opening soon", want: "Nobody runs these yet",
};
export const left = (n: number) => (n === 1 ? "1 place left" : `${n} places left`);
export const fansN = (n: number) => (n === 1 ? "1 fan" : `${n} fans`);
export const wantIt = (n: number) => (n === 1 ? "wants it" : "want it");
export const where = (o: Listed) =>
  !o.city ? "Added by a fan" : o.tab === "open" ? `From ${o.city}. ${o.left ? `${left(o.left)} of ${o.of}` : "Full"}`
    : o.tab === "soon" ? `From ${o.city}. Opens ${o.opens}` : `From ${o.city}`;
export const stand = (o: Listed, label = "") =>
  o.photo ? flatPhoto(o.photo, label, `h${o.tab}${o.id}`) : flat(o.art ?? "parcel", label, `h${o.tab}${o.id}`);

/** The three cards on the landing page, as HTML for both the server and the scene. */
export const cardsHtml = (list: Listed[], tab: Tab, currency: Currency) => list.map((o, i) =>
  `<article class="o" data-i="${i}"><h3>${escape(o.title)}</h3><p>${escape(where(o))}</p>` + (tab === "open"
    ? `<div class="price"><b>${price(o.total!, currency)}</b><span>${escape(atLeast(o.least!, o.total!, o.by!, currency))}</span></div><a class="btn red" href="/orders/${o.id}" data-do="join">${o.left ? "Join" : "See the order"}</a>`
    : `<div class="price"><b>${fansN(o.wants!)}</b><span>${wantIt(o.wants!)}</span></div><div class="act"><button class="btn ${o.mine ? "on" : "red"}" type="button" data-do="want" aria-pressed="${!!o.mine}">${o.mine ? "On your list" : tab === "soon" ? "I want this" : "I want this too"}</button>${tab === "want" ? `<a class="linkbtn" href="/start?wanted=${o.id}" data-do="run">Run this order</a>` : ""}</div>`)
  + "</article>").join("");

const WORDS: Record<string, string> = {
  album: " album cd", cards: " trading cards", light: " lightstick", plush: " toy bear", hoodie: " merch clothes",
};
export const search = (all: Listed[], query: string) => {
  const q = query.trim().toLowerCase();
  if (!q) return all;
  return all.filter((o) => `${o.title} ${o.short} from ${o.city}${WORDS[(o.art ?? "").replace("2", "")] ?? ""}`.toLowerCase().includes(q));
};
export const hitsHtml = (found: Listed[], currency: Currency) => found.length
  ? found.map((o) => `<button class="hit" type="button" data-t="${o.tab}" data-id="${o.id}">${stand(o)}<span><b>${escape(o.short)}</b>${o.tab === "open"
    ? `${price(o.total!, currency)}<i style="font-style:normal">, ${o.left ? left(o.left) : "full"}</i>`
    : o.tab === "soon" ? "Coming up" : `${fansN(o.wants!)} ${wantIt(o.wants!)}`}</span></button>`).join("")
  : '<button class="hit none" type="button">Nobody is running this yet. Want it?</button>';
