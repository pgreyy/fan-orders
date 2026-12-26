import "server-only";
import { Operation, StrKey } from "@stellar/stellar-sdk";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { sql } from "./db";
import { net, operator } from "./keys";
import { Refused } from "./limits";

const APP = process.env.NEXT_PUBLIC_PRIVY_APP_ID!;
const PRIVY = "https://api.privy.io/v1";
const keys = createRemoteJWKSet(new URL(`${PRIVY}/apps/${APP}/jwks.json`), { timeoutDuration: 10_000 });

async function privy(path: string, body?: object, once?: string) {
  const response = await fetch(PRIVY + path, {
    method: body ? "POST" : "GET", body: body && JSON.stringify(body), signal: AbortSignal.timeout(15_000), cache: "no-store",
    headers: {
      "content-type": "application/json", "privy-app-id": APP, ...(once ? { "privy-idempotency-key": once } : {}),
      authorization: `Basic ${Buffer.from(`${APP}:${process.env.PRIVY_APP_SECRET}`).toString("base64")}`,
    },
  });
  if (!response.ok) throw new Error(`Privy answered ${response.status} to ${path.split("/")[1]}`);
  return response.json();
}

/** Who a login token belongs to. Privy signs it, so nothing else the browser says counts. */
async function userOf(token: string): Promise<string> {
  const { payload } = await jwtVerify(token, keys, { algorithms: ["ES256"], issuer: "privy.io", audience: APP })
    .catch((error) => { console.warn("Login token refused", error?.code); throw new Refused("Log in with Google again.", 401); });
  if (!payload.sub) throw new Refused("Log in with Google again.", 401);
  return payload.sub;
}

/** The account Privy keeps for this person. They own it, so only their own login can sign for it. */
async function accountFor(user: string): Promise<string> {
  const { linked_accounts: linked } = await privy(`/users/${encodeURIComponent(user)}`) as { linked_accounts: Record<string, string>[] };
  if (!linked.some((one) => one.type === "google_oauth")) throw new Refused("Use a Google account.", 403);
  const { address } = linked.find((one) => one.type === "wallet" && one.chain_type === "stellar")
    ?? await privy("/wallets", { chain_type: "stellar", owner: { user_id: user } }, `kachee-${user}`);
  if (!StrKey.isValidEd25519PublicKey(address)) throw new Error("Privy gave no usable account");
  await sql`insert into google (privy_user, address) values (${user}, ${address}) on conflict (privy_user) do nothing`;
  const [row] = await sql`select address from google where privy_user = ${user}`;
  return row.address;
}

const exists = (address: string) => net.server.getAccountEntry(address).then(() => true, () => false);

/** Checks the login and makes sure the person's account is ready. Returns its address. */
export async function enterWithGoogle(token: string): Promise<string> {
  const user = await userOf(token);
  const [known] = await sql`select address from google where privy_user = ${user}`;
  const address: string = known?.address ?? await accountFor(user);
  if (!(await exists(address))) {
    await net.submit(operator(), [Operation.createAccount({ destination: address, startingBalance: "2" })], "open account")
      .catch(async (error) => { if (!(await exists(address))) throw error; });
  }
  return address;
}

export async function isGoogleAccount(address: string): Promise<boolean> {
  const [row] = await sql`select 1 from google where address = ${address}`;
  return !!row;
}
