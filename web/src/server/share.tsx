import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import art from "../ui/art.json";
import { isArt } from "../ui/flat";
import { openPhoto } from "./photos";

export const size = { width: 1200, height: 630 };
const INK = "#0E1B4A", SKY = "#B4D5F7";
const sheetFile = () => readFile(path.join(process.cwd(), "public", "art.webp"));
const font = (weight: string) => readFile(path.join(process.cwd(), "src", "assets", `Gabarito-${weight}.ttf`));

/** One drawing cut out of the sheet. */
async function cell(id: string) {
  const { c } = art.s[isArt(id) ? id : "parcel"];
  const sheet = sharp(await sheetFile()), whole = await sheet.metadata();
  const width = whole.width / art.cols, height = whole.height / art.rows;
  const png = await sheet.extract({ left: c[0] * width, top: c[1] * height, width, height }).png().toBuffer();
  return `data:image/png;base64,${png.toString("base64")}`;
}
async function photo(pathname: string) {
  const found = await openPhoto(pathname);
  if (found?.statusCode !== 200) return null;
  const png = await sharp(Buffer.from(await new Response(found.stream).arrayBuffer())).resize(520, 696, { fit: "cover" }).png().toBuffer();
  return `data:image/png;base64,${png.toString("base64")}`;
}
const Bird = () => (
  <svg width="72" height="61" viewBox="0 0 80 68"><path d="M20 40 2 22l-2 7 16 20z" fill={INK} /><path d="M16 42C18 24 34 16 48 19c4-12 20-13 24 0l8 4-8 4c0 20-14 33-34 33-14 0-23-8-22-18z" fill={INK} /><path d="M38 60c20 0 34-13 34-31-8 8-28 8-34 31z" fill={SKY} /><path d="M20 41c8-12 22-13 30-6-5 13-18 17-29 14z" fill="#2F6BFF" /><circle cx="63" cy="19" r="2.6" fill={SKY} /></svg>
);

export async function sharePicture({ title, lines, art: ids, photo: own }: { title: string; lines: string[]; art: string[]; photo?: string }) {
  const [bold, semi, uploaded, ...cells] = await Promise.all([
    font("ExtraBold"), font("SemiBold"),
    own ? photo(own) : null, ...ids.map(cell)]);
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", background: SKY, color: INK, padding: 64, fontFamily: "Gabarito", alignItems: "center", gap: 40 }}>
      <div style={{ display: "flex", flexDirection: "column", flex: 1, height: "100%", justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 18, fontSize: 48, fontWeight: 800 }}><Bird />Kachee</div>
        <div style={{ display: "flex", fontSize: title.length > 34 ? 64 : 78, lineHeight: 1.05, fontWeight: 800 }}>{title}</div>
        <div style={{ display: "flex", gap: 40, fontSize: 42, fontWeight: 600 }}>{lines.map((line) => <span key={line}>{line}</span>)}</div>
      </div>
      <div style={{ display: "flex", alignItems: "flex-end" }}>
        {uploaded ? <img src={uploaded} width={330} height={442} style={{ borderRadius: 34, border: "10px solid #fff" }} />
          : cells.map((src, i) => <img key={i} src={src} width={cells.length > 1 ? 230 : 334} height={cells.length > 1 ? 345 : 501} style={{ marginLeft: i ? -40 : 0 }} />)}
      </div>
    </div>,
    { ...size, fonts: [{ name: "Gabarito", data: bold, weight: 800 }, { name: "Gabarito", data: semi, weight: 600 }] });
}
