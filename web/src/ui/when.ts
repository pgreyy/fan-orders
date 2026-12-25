const UTC = { timeZone: "UTC" } as const;
/** "8 February" */
export const day = (seconds: number) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", ...UTC }).format(seconds * 1000);
/** "December 2026" */
export const month = (date: Date) => new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", ...UTC }).format(date);
/** Near moments need the hour: "14:05". Others only the day. */
export function moment(seconds: number, now: number, timeZone?: string): string {
  if (Math.abs(seconds - now) > 36 * 3600) return day(seconds);
  const clock = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone }).format(seconds * 1000);
  const date = (s: number) => new Intl.DateTimeFormat("en-GB", { dateStyle: "short", timeZone }).format(s * 1000);
  return date(seconds) === date(now) ? clock : `${clock} on ${new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone }).format(seconds * 1000)}`;
}
