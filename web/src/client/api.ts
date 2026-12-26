"use client";
import { startAuthentication } from "@simplewebauthn/browser";
import { usesGoogle } from "./who";

/** A sentence that can be shown to a person as it is. */
export class Say extends Error {}
/** The fingerprint prompt was closed. Not an error: go back to where they were. */
export class Cancelled extends Error {}

const isCancel = (error: unknown): boolean => {
  for (let e = error as any, i = 0; e && i < 5; e = e.cause ?? e.originalError, i++) {
    if (e.name === "NotAllowedError" || e.name === "AbortError" || e.code === "ERROR_CEREMONY_ABORTED" || /cancel/i.test(String(e.message))) return true;
  }
  return false;
};
export const orCancelled = (error: unknown) => (isCancel(error) ? new Cancelled() : error as Error);
const FAILED = "That didn't go through. Try again.";

async function send(path: string, method: string, body?: unknown) {
  const form = body instanceof FormData;
  const response = await fetch(path, {
    method, headers: body && !form ? { "content-type": "application/json" } : undefined,
    body: form ? body : body === undefined ? undefined : JSON.stringify(body),
  }).catch(() => { throw new Say(FAILED); });
  return { status: response.status, data: await response.json().catch(() => ({})) };
}

let proving: Promise<unknown> | undefined;
/** Google users show their login again. Everyone else is asked for the fingerprint once, and we let the server check it against the account's own key. */
export function proveItsMe(): Promise<unknown> {
  return proving ??= (async () => {
    if (usesGoogle()) return (await import("./google")).renew();
    const { status, data } = await send("/api/session", "POST");
    if (status !== 200) throw new Say(data.error ?? FAILED);
    const { accountId, credentialId } = await (await import("./account")).known();
    let response;
    try {
      response = await startAuthentication({ optionsJSON: {
        challenge: data.challenge, rpId: data.rpId, userVerification: "required",
        allowCredentials: credentialId ? [{ id: credentialId, type: "public-key" }] : [],
      } });
    } catch (error) {
      throw orCancelled(error);
    }
    const answer = await send("/api/session", "PUT", { id: data.id, response });
    if (answer.status !== 200) throw new Say(answer.data.error ?? FAILED);
    if (accountId && answer.data.address !== accountId) throw new Say("That belongs to another stand.");
  })().finally(() => { proving = undefined; });
}

/** Calls the site. When it needs proof of who is asking, gets it and tries once more. */
export async function api<T = any>(path: string, method = "GET", body?: unknown): Promise<T> {
  let { status, data } = await send(path, method, body);
  if (status === 401) {
    await proveItsMe();
    ({ status, data } = await send(path, method, body));
  }
  if (status !== 200) throw new Say(data.error && data.error !== "fingerprint" ? data.error : FAILED);
  return data;
}

/** HEIC files start with "ftyp" and a brand. Some systems give them no type, so the file itself is asked. */
async function isHeic(file: File) {
  const start = new TextDecoder("latin1").decode(await file.slice(4, 32).arrayBuffer().catch(() => new ArrayBuffer(0)));
  return /^image\/hei[cf]/.test(file.type) || /\.hei[cf]$/i.test(file.name) || /^ftyp.*(hei[cxms]|hev[cx]|mif1|msf1)/s.test(start);
}

/** Shrinks a photo in the browser, then uploads it. */
export async function uploadPhoto(file: File, kind: "public" | "receipt" | "box" | "report", order?: string) {
  let small: Blob = file;
  try {
    const picture = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, 1600 / Math.max(picture.width, picture.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(picture.width * scale);
    canvas.height = Math.round(picture.height * scale);
    canvas.getContext("2d")!.drawImage(picture, 0, 0, canvas.width, canvas.height);
    small = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("empty"))), "image/jpeg", 0.88));
  } catch {
    // The server can't open HEIC either, so say it now. Anything else it decides on itself.
    if (await isHeic(file)) throw new Say("This browser can't open HEIC photos. Use a JPG or PNG instead.");
  }
  if (small.size > 4 * 1024 * 1024) throw new Say("Use a photo of up to 4 MB.");
  const form = new FormData();
  form.set("file", new File([small], "photo", { type: small.type }));
  form.set("kind", kind);
  if (order) form.set("order", order);
  return api<{ path: string; url: string; sha256: string }>("/api/photos", "POST", form);
}
