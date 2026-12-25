import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { get, put } from "@vercel/blob";
import sharp from "sharp";
import { Refused } from "./limits";

export const MAX_PHOTO = 4 * 1024 * 1024;
const KINDS = new Set(["jpeg", "png", "webp", "heif"]);

/** Re-encoding drops everything that is not picture, the place it was taken included. */
export async function savePhoto(file: unknown, folder: string): Promise<{ path: string; sha256: string }> {
  if (!(file instanceof File) || file.size > MAX_PHOTO) throw new Refused("Use a photo of up to 4 MB.");
  const input = Buffer.from(await file.arrayBuffer());
  let output: Buffer;
  try {
    const { format } = await sharp(input).metadata();
    if (!format || !KINDS.has(format)) throw new Error("format");
    output = await sharp(input, { limitInputPixels: 50_000_000 }).rotate()
      .resize(1600, 1600, { fit: "inside", withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
  } catch {
    throw new Refused("We can't open that photo. Try a JPG or PNG.");
  }
  const sha256 = createHash("sha256").update(output).digest("hex");
  // Private files carry their own hash in the name, so it can be compared with the chain later.
  const path = folder === "pub" ? `pub/${randomUUID()}.webp` : `${folder}/${sha256}.webp`;
  await put(path, output, { access: "private", contentType: "image/webp", addRandomSuffix: false, allowOverwrite: true, abortSignal: AbortSignal.timeout(30_000) });
  return { path, sha256 };
}

export const isPublicPhoto = (path: unknown): path is string =>
  typeof path === "string" && /^pub\/[0-9a-f-]{36}\.webp$/.test(path);
export const openPhoto = (path: string) => get(path, { access: "private" });
export const photoUrl = (path: string) => `/api/photos/${path}`;
