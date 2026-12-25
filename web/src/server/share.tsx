import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import art from "../ui/art.json";
import { isArt } from "../ui/flat";
import { Logo } from "../ui/Logo";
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
export async function sharePicture({ title, lines, art: ids, photo: own }: { title: string; lines: string[]; art: string[]; photo?: string }) {
  const [bold, semi, uploaded, ...cells] = await Promise.all([
    font("ExtraBold"), font("SemiBold"),
    own ? photo(own) : null, ...ids.map(cell)]);
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", background: SKY, color: INK, padding: 64, fontFamily: "Gabarito", alignItems: "center", gap: 40 }}>
      <div style={{ display: "flex", flexDirection: "column", flex: 1, height: "100%", justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 18, fontSize: 48, fontWeight: 800 }}><Logo size={72} square={INK} bar="#fff" />Kachee</div>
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
