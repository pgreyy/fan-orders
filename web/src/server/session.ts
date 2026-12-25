import "server-only";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { verifyAuthenticationResponse } from "@simplewebauthn/server";
import { cookies } from "next/headers";
import { cache } from "react";
import { sql } from "./db";
import { Refused } from "./limits";
import { accountOf, publicKeyOf } from "./passkey";

const COOKIE = "kachee-session";
const WEEK = 7 * 86_400;
const digest = (token: string) => createHmac("sha256", process.env.SESSION_SECRET!).update(token).digest("hex");

export async function startSession(person: string) {
  const token = randomBytes(32).toString("base64url");
  await sql`insert into sessions (token_hash, person, expires_at) values (${digest(token)}, ${person}, now() + interval '7 days')`;
  await sql`delete from sessions where expires_at < now()`;
  (await cookies()).set(COOKIE, token, {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: WEEK,
  });
}

/** The account that proved itself in this browser, or null. */
export const signedIn = cache(async (): Promise<string | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const [row] = await sql`select person from sessions where token_hash = ${digest(token)} and expires_at > now()`;
  return row?.person ?? null;
});

export async function mustBeSignedIn(): Promise<string> {
  const person = await signedIn();
  if (!person) throw new Refused("fingerprint", 401);
  return person;
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await sql`delete from sessions where token_hash = ${digest(token)}`;
  jar.delete(COOKIE);
}

/** One use, five minutes. */
export async function newChallenge() {
  const id = randomUUID(), challenge = randomBytes(32).toString("base64url");
  await sql`delete from challenges where expires_at < now()`;
  await sql`insert into challenges (id, challenge, expires_at) values (${id}, ${challenge}, now() + interval '5 minutes')`;
  return { id, challenge, rpId: process.env.NEXT_PUBLIC_RP_ID! };
}

/** A P-256 point in the COSE form the check expects. */
const cose = (point: Uint8Array) => Buffer.concat([
  Buffer.from("a5010203262001215820", "hex"), point.subarray(1, 33), Buffer.from("225820", "hex"), point.subarray(33, 65)]);

export async function proveFingerprint(id: unknown, response: any): Promise<string> {
  const [row] = await sql`delete from challenges where id = ${String(id)} and expires_at > now() returning challenge`;
  if (!row || typeof response?.id !== "string") throw new Refused("That took too long. Try again.");
  const credentialId = Buffer.from(response.id, "base64url");
  const account = accountOf(credentialId);
  const point = await publicKeyOf(account, credentialId);
  if (!point) throw new Refused("We couldn't find a stand for this fingerprint.", 404);
  const { verified } = await verifyAuthenticationResponse({
    response, expectedChallenge: row.challenge, expectedOrigin: process.env.NEXT_PUBLIC_SITE_URL!,
    expectedRPID: process.env.NEXT_PUBLIC_RP_ID!, requireUserVerification: true,
    credential: { id: response.id, publicKey: new Uint8Array(cose(point)), counter: 0 },
  }).catch(() => ({ verified: false }));
  if (!verified) throw new Refused("That fingerprint didn't match. Try again.", 403);
  await startSession(account);
  return account;
}
