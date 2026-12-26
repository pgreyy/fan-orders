"use client";
import { Account, Address, Contract, Operation, TransactionBuilder, rpc, scValToNative, xdr } from "@stellar/stellar-sdk";
import type { SmartAccountKit } from "smart-account-kit";
import { Client as OrdersBindings } from "../../../client/src/bindings";
import { Client as ExchangeBindings } from "../../../client/src/exchange-bindings";
import config from "../config/testnet.json";
import { Cancelled, Say, orCancelled } from "./api";
import { confirmMoney } from "./Confirm";
import { NOTHING_MOVED, explain } from "./errors";
import { movesOf, type Moves } from "./moves";
import { person, usesGoogle } from "./who";

const NOBODY = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const server = new rpc.Server(config.rpcUrl);

let loading: Promise<SmartAccountKit> | undefined;
export const kit = () => loading ??= import("smart-account-kit").then(({ SmartAccountKit, IndexedDBStorage }) =>
  new SmartAccountKit({
    rpcUrl: config.rpcUrl,
    networkPassphrase: config.passphrase,
    accountWasmHash: "c514d35ea67eaea9bfc1fb3327854c0c06111bc1ddebd4fe217c504c1004b9e1",
    webauthnVerifierAddress: "CC7EKIHQP3TN4CARQDND6CEOY2UXLWWC2X5GHTD5NLAT7BG5GPZIOM3F",
    relayerUrl: "/api/relay",
    storage: new IndexedDBStorage(),
    rpId: process.env.NEXT_PUBLIC_RP_ID,
    rpName: "Kachee",
  }));

let restoring: Promise<unknown> | undefined;
/** The account this device already knows, without asking for anything. */
export async function known(): Promise<{ accountId?: string; credentialId?: string }> {
  const k = await kit();
  if (!k.contractId) await (restoring ??= k.connectWallet().catch(() => null).finally(() => { restoring = undefined; }));
  return { accountId: k.contractId, credentialId: k.credentialId };
}

/** Follows a sent transaction until the network has decided. Never guesses. */
async function settle(hash: string, waiting?: () => void, spent?: () => Promise<boolean | null>) {
  for (let i = 0; ; i++) {
    const found = await server.getTransaction(hash).catch(() => null);
    if (found?.status === "SUCCESS") return found;
    if (found?.status === "FAILED") return null;
    if (i === 12) waiting?.();
    // Once its signature has run out unused, it can never be applied.
    if (i > 20 && i % 10 === 0 && spent && (await spent()) === false) return null;
    if (i > 20 && !spent && i > 180) return null;
    await sleep(1_000);
  }
}

/** Makes the account. Returns its address, or throws Cancelled. */
export async function createAccount(name: string, waiting?: () => void): Promise<string> {
  const k = await kit();
  let made;
  try {
    made = await k.createWallet("Kachee", name, { autoSubmit: true });
  } catch (error) {
    throw orCancelled(error);
  }
  const { contractId, submitResult } = made;
  if (submitResult && !submitResult.success) {
    if (!submitResult.hash || !(await settle(submitResult.hash, waiting))) throw new Say("That didn't go through. Try again.");
  }
  return contractId;
}

export async function findAccount(): Promise<string> {
  const k = await kit();
  try {
    const found = await k.connectWallet({ prompt: true });
    if (found) return found.contractId;
  } catch (error) {
    const plain = orCancelled(error);
    if (plain instanceof Cancelled) throw plain;
    console.warn(error);
  }
  throw new Say("We couldn't find your stand.");
}

export async function forgetAccount() {
  await (await kit()).disconnect();
}

const options = { networkPassphrase: config.passphrase, rpcUrl: config.rpcUrl };
const specs = {
  orders: { id: config.fanOrders, bindings: new OrdersBindings({ contractId: config.fanOrders, ...options }) },
  exchange: { id: config.exchange, bindings: new ExchangeBindings({ contractId: config.exchange, ...options }) },
};
const operation = (on: keyof typeof specs, name: string, args: object) => {
  const { id, bindings } = specs[on];
  return new Contract(id).call(name, ...bindings.spec.funcArgsToScVals(name, args));
};
async function simulate(op: xdr.Operation) {
  const tx = new TransactionBuilder(new Account(NOBODY, "0"), { fee: "100", networkPassphrase: config.passphrase })
    .addOperation(op).setTimeout(60).build();
  const first = tx.operations[0];
  if (first.type !== "invokeHostFunction") throw new Error("not a call");
  return { func: first.func, result: await server.simulateTransaction(tx) };
}

export async function balance(currency: keyof typeof config.tokens, address: string): Promise<bigint> {
  const { result } = await simulate(new Contract(config.tokens[currency]).call("balance", new Address(address).toScVal()));
  if (rpc.Api.isSimulationError(result)) throw new Error(result.error);
  return scValToNative(result.result!.retval) as bigint;
}
export async function quoteIn(currency: keyof typeof config.tokens, usd: bigint): Promise<bigint> {
  const { result } = await simulate(operation("exchange", "quote_in", { token_in: config.tokens[currency], usd_amount: usd }));
  if (rpc.Api.isSimulationError(result)) throw new Error(result.error);
  return scValToNative(result.result!.retval) as bigint;
}

const invocations = (node: xdr.SorobanAuthorizedInvocation): number =>
  1 + node.subInvocations.reduce((n, sub) => n + invocations(sub), 0);

export interface Hints {
  waiting?: () => void; at?: string; short?: () => Promise<string | undefined>;
  /** Gets the exact money this call moves before it is signed. `ask` is the usual confirm step, which only Google users have. */
  approve?: (moves: Moves, ask: () => Promise<void>) => Promise<void>;
}

/** Calls one of our contracts for this person: one fingerprint, or one confirm step for Google users, then waits until it is certain. */
export async function act(on: keyof typeof specs, name: string, args: object, hints: Hints = {}): Promise<unknown> {
  const google = usesGoogle();
  let func: xdr.HostFunction, entries: xdr.SorobanAuthorizationEntry[], events: xdr.DiagnosticEvent[];
  try {
    const recorded = await simulate(operation(on, name, args));
    if (rpc.Api.isSimulationError(recorded.result)) {
      const plain = explain(recorded.result.error, hints.at);
      throw plain.message.startsWith("You need") ? explain(recorded.result.error, hints.at, await hints.short?.()) : plain;
    }
    func = recorded.func;
    entries = recorded.result.result?.auth ?? [];
    events = recorded.result.events;
  } catch (error) {
    throw error instanceof Say ? error : new Say(NOTHING_MOVED);
  }

  let until = 0;
  if (google || hints.approve) {
    const moves = movesOf(events, person()!), ask = async () => { if (google) await confirmMoney(moves); };
    // Never sign a payment whose amount could not be shown.
    if (!events.length && entries.some((entry) => entry.rootInvocation.subInvocations.length)) throw new Say(NOTHING_MOVED);
    await (hints.approve ? hints.approve(moves, ask) : ask());
  }
  if (entries.length && google) {
    const { signEntries } = await import("./google");
    until = (await server.getLatestLedger()).sequence + 30;
    try {
      entries = await signEntries(entries, until);
    } catch (error) {
      if (error instanceof Say) throw error;
      console.warn(error);
      throw new Say(NOTHING_MOVED);
    }
  } else if (entries.length) {
    const { accountId } = await known();
    if (!accountId) await findAccount();
    const k = await kit();
    until = (await server.getLatestLedger()).sequence + 30; // about two and a half minutes
    try {
      entries = await Promise.all(entries.map((entry) => k.signAuthEntry(entry, {
        expiration: until, contextRuleIds: Array(invocations(entry.rootInvocation)).fill(0),
      })));
    } catch (error) {
      const plain = orCancelled(error);
      if (plain instanceof Cancelled) throw plain;
      console.warn(error);
      throw new Say(NOTHING_MOVED);
    }
  }

  // A signature works once. The network keeps its number, so this tells for sure whether it was used.
  const spent = entries.length ? async () => {
    const { credentials } = entries[0];
    const signed = credentials.type === "sorobanCredentialsAddressV2" ? credentials.addressV2
      : credentials.type === "sorobanCredentialsAddress" ? credentials.address : null;
    if (!signed) return null;
    const { address, nonce } = signed;
    try {
      const { entries: found, latestLedger } = await server.getLedgerEntries(xdr.LedgerKey.contractData(new xdr.LedgerKeyContractData({
        contract: address, key: xdr.ScVal.scvLedgerKeyNonce(new xdr.ScNonceKey({ nonce })),
        durability: xdr.ContractDataDurability.temporary,
      })));
      return found.length ? true : latestLedger > until + 1 ? false : null;
    } catch { return null; }
  } : undefined;

  const response = await fetch("/api/relay", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ func: func.toXdr("base64"), auth: entries.map((entry) => entry.toXdr("base64")) }),
  }).then(async (r) => ({ status: r.status, data: await r.json() })).catch(() => null);
  const hash: string | undefined = response?.data?.data?.hash;
  if (hash) {
    const done = await settle(hash, hints.waiting, spent);
    if (done) return done.returnValue ? scValToNative(done.returnValue) : undefined;
    throw new Say(NOTHING_MOVED);
  }
  // Refused before anything was sent.
  if (response && [403, 422, 429].includes(response.status)) {
    throw response.status === 422 ? explain(String(response.data.error), hints.at) : response.status === 429
      ? new Say(response.data.error) : new Say(NOTHING_MOVED);
  }
  if (!spent) throw new Say("That didn't go through. Try again.");
  // No answer, so it may have been sent. Look on the chain before saying anything.
  hints.waiting?.();
  for (;;) {
    const used = await spent();
    if (used) return undefined;
    if (used === false) throw new Say(NOTHING_MOVED);
    await sleep(3_000);
  }
}
