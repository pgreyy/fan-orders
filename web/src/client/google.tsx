"use client";
import { PrivyProvider, useLoginWithOAuth, usePrivy, useUser } from "@privy-io/react-auth";
import { useSignRawHash } from "@privy-io/react-auth/extended-chains";
import { authorizeEntry, xdr } from "@stellar/stellar-sdk";
import { createRoot } from "react-dom/client";
import config from "../config/testnet.json";
import { Say } from "./api";
import { goToGoogle, person } from "./who";

/** Privy keeps the keys of people who log in with Google. It is only loaded when one of them needs it. */
interface Bridge {
  ready: boolean; authenticated: boolean; state: { status: string };
  addresses: string[];
  getAccessToken(): Promise<string | null>;
  logout(): Promise<void>;
  refreshUser(): Promise<unknown>;
  start(): Promise<void>;
  sign(address: string, hash: `0x${string}`): Promise<string>;
}
let now: Bridge | undefined, begun = false;
function Inside() {
  const { ready, authenticated, user, getAccessToken, logout } = usePrivy();
  const { state, initOAuth } = useLoginWithOAuth(), { signRawHash } = useSignRawHash(), { refreshUser } = useUser();
  now = {
    ready, authenticated, state, getAccessToken, logout, refreshUser,
    addresses: (user?.linkedAccounts ?? []).flatMap((one) => (one.type === "wallet" && one.address ? [one.address] : [])),
    start: () => initOAuth({ provider: "google" }),
    sign: async (address, hash) => (await signRawHash({ address, chainType: "stellar", hash })).signature,
  };
  return null;
}

async function until(test: (bridge: Bridge) => boolean, seconds: number): Promise<Bridge> {
  if (!begun) {
    begun = true;
    // Privy signs inside a hidden frame, which only loads when it is part of the page.
    createRoot(document.body.appendChild(document.createElement("div"))).render(
      <PrivyProvider appId={process.env.NEXT_PUBLIC_PRIVY_APP_ID!} config={{
        loginMethods: ["google"], externalWallets: { disableAllExternalWallets: true },
        embeddedWallets: { showWalletUIs: false, ethereum: { createOnLogin: "off" }, solana: { createOnLogin: "off" } },
      }}><Inside /></PrivyProvider>);
  }
  for (const end = Date.now() + seconds * 1_000; Date.now() < end;) {
    if (now && test(now)) return now;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Say("Google login didn't answer. Try again.");
}
const ready = () => until((bridge) => bridge.ready, 30);

/** On the way back from Google, waits for the login to finish. Otherwise says whether there already is one. */
export async function arrived(returning: boolean): Promise<boolean> {
  const bridge = await ready();
  if (!returning || bridge.authenticated) return bridge.authenticated;
  return (await until((b) => b.authenticated || b.state.status === "error", 30)).authenticated;
}
export const start = async () => (await ready()).start();

/** Shows the login to our server, which checks it with Privy and works out the account itself. */
export async function enter(): Promise<{ person: { address: string; name: string; look: string } | null; address: string }> {
  const token = await (await ready()).getAccessToken();
  if (!token) throw new Say("Log in with Google again.");
  const response = await fetch("/api/google", { method: "POST", headers: { authorization: `Bearer ${token}` } }).catch(() => null);
  const data = await response?.json().catch(() => null);
  if (!response?.ok || !data) throw new Say(data?.error ?? "That didn't go through. Try again.");
  return data;
}

/** The person in this browser, still logged in with Google. If not, sends them there first. */
async function mine(): Promise<{ bridge: Bridge; address: string }> {
  const bridge = await ready(), address = person();
  if (!address || !bridge.authenticated) {
    goToGoogle({ kind: "again" });
    throw new Say("Log in with Google again.");
  }
  return { bridge, address };
}
export async function renew() {
  await mine();
  const { address } = await enter();
  if (address !== person()) throw new Say("That belongs to another stand.");
}

export async function signEntries(entries: xdr.SorobanAuthorizationEntry[], last: number) {
  const { bridge, address } = await mine();
  // The account was made on our server, so a login from before that doesn't list it yet.
  if (!bridge.addresses.includes(address)) await bridge.refreshUser();
  return Promise.all(entries.map((entry) => authorizeEntry(entry, async (_, payload) => {
    const signature = await now!.sign(address, `0x${Buffer.from(payload).toString("hex")}`);
    return { signature: Buffer.from(signature.replace(/^0x/, ""), "hex"), publicKey: address };
  }, last, config.passphrase, address)));
}

export async function leave() {
  try { await (await until((bridge) => bridge.ready, 8)).logout(); } catch (error) { console.warn(error); }
  for (const key of Object.keys(localStorage)) if (key.startsWith("privy:")) localStorage.removeItem(key);
}
