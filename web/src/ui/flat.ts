import art from "./art.json";

export type ArtKey = keyof typeof art.s;
export const isArt = (key: unknown): key is ArtKey => typeof key === "string" && key in art.s;

/** The two picture sheets. Raise the number when they change, because browsers keep them for a week. */
export const SHEETS = { art: "art.webp?v=2", shadow: "shadow.webp?v=2" };

const WOMEN = ["you", ...[1, 3, 5, 7, 8, 9, 11, 12, 13, 14, 16, 17, 19, 20, 22, 23, 37, 38].map((i) => `f${i}`)];
const MEN = [24, 0, 2, 4, 6, 10, 15, 18, 21, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36].map((i) => `f${i}`);
export const LOOKS: Record<"all" | "women" | "men", string[]> = {
  all: WOMEN.flatMap((w, i) => [w, MEN[i]]).concat(MEN.slice(WOMEN.length)), women: WOMEN, men: MEN,
};
export const isLook = (key: unknown): key is string => typeof key === "string" && LOOKS.all.includes(key);

export const escape = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const PHOTO = "M58 96h204a28 28 0 0 1 28 28v292a28 28 0 0 1 -28 28H58a28 28 0 0 1 -28 -28V124a28 28 0 0 1 28 -28z";
const frame = (label: string, inside: string) =>
  `<svg class="flat" viewBox="-16 -20 380 520" ${label ? `role="img" aria-label="${escape(label)}"` : 'aria-hidden="true"'}>${inside}</svg>`;
const base = '<path class="pl2" d="M66 446h196a14 10 0 0 1 0 24H66a14 10 0 0 1 0-24z"/>';
const cast = 'transform="translate(0 452) matrix(1 0 .3 -.15 0 0) translate(0 -452)" opacity=".75"';

/** The acrylic stand as a picture. `empty` leaves the plate clear, as for wanted things. */
export function flat(id: string, label = "", key = Math.random().toString(36).slice(2, 7), empty = false): string {
  const { c, p } = art.s[isArt(id) ? id : "parcel"];
  const image = (file: string) =>
    `<image href="/${file}" x="${-c[0] * 320}" y="${-c[1] * 480}" width="${art.cols * 320}" height="${art.rows * 480}"/>`;
  const print = (file: string) => (empty ? "" : `<g clip-path="url(#${key})">${image(file)}</g>`);
  return frame(label, `<clipPath id="${key}"><rect width="320" height="480"/></clipPath><g ${cast}>${print(SHEETS.shadow)}</g>${base}<path class="pl" d="M${p.map((q) => q.join(" ")).join("L")}z"/>${print(SHEETS.art)}`);
}

/** A stand without its base or shadow, cut close to the plate. For dark backgrounds. */
export function bust(id: ArtKey, key: string): string {
  const { c, p } = art.s[id], xs = p.map((q) => q[0]), ys = p.map((q) => q[1]);
  const x = Math.min(...xs) - 2, y = Math.min(...ys) - 2;
  return `<svg viewBox="${x} ${y} ${Math.max(...xs) + 2 - x} ${Math.max(...ys) + 2 - y}" aria-hidden="true"><clipPath id="${key}"><rect width="320" height="480"/></clipPath><path d="M${p.map((q) => q.join(" ")).join("L")}z" fill="var(--halo)" fill-opacity=".25" stroke="var(--halo)" stroke-width="4" stroke-linejoin="round"/><g clip-path="url(#${key})"><image href="/${SHEETS.art}" x="${-c[0] * 320}" y="${-c[1] * 480}" width="${art.cols * 320}" height="${art.rows * 480}"/></g></svg>`;
}

/** The same rounded plate, border, base and shadow, with an uploaded photo inside. */
export function flatPhoto(url: string, label = "", key = Math.random().toString(36).slice(2, 7)): string {
  return frame(label, `<clipPath id="${key}"><path d="${PHOTO}"/></clipPath><g ${cast}><path d="${PHOTO}" fill="var(--cast)" opacity=".28"/></g>${base}<path class="pl" d="${PHOTO}"/><g clip-path="url(#${key})"><image href="${escape(url)}" x="30" y="96" width="260" height="348" preserveAspectRatio="xMidYMid slice"/></g>`);
}
