"use client";
import type { Currency } from "../ui/money";

/** The account this browser last used. Only a hint: the server decides from its own session. */
export const person = () => /(?:^|; )kachee-person=([CG][A-Z2-7]{55})/.exec(document.cookie)?.[1];
/** Google users have an account that starts with G. Passkey accounts start with C. */
export const usesGoogle = () => !!person()?.startsWith("G");

export interface Trip {
  kind: "up" | "in" | "again"; stand?: { name: string; look: string }; currency?: Currency; back?: string; started?: boolean;
}
const TRIP = "kachee-google";
export const trip = (): Trip | null => { try { return JSON.parse(sessionStorage.getItem(TRIP) ?? "null"); } catch { return null; } };
export const keepTrip = (next: Trip | null) => next ? sessionStorage.setItem(TRIP, JSON.stringify(next)) : sessionStorage.removeItem(TRIP);

/** Google asks on its own page, so what they were doing is kept for when they come back. */
export function goToGoogle(next: Trip) {
  const saved = sessionStorage.getItem("kachee-back");
  sessionStorage.removeItem("kachee-back");
  const here = location.pathname === "/" ? "/#start" : location.pathname + location.search;
  keepTrip({ ...next, back: saved?.startsWith("/") ? saved : here });
  location.assign("/in");
}
