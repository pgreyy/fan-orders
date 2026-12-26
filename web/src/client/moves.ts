import { StrKey, scValToNative, xdr } from "@stellar/stellar-sdk";
import config from "../config/testnet.json";
import type { Currency } from "../ui/money";

export interface Money { currency: Currency; amount: bigint }
/** What a call does with money: out of this person's hands, into them, and to other people. */
export interface Moves { pay: Money[]; get: Money[]; others: Money[] }

const CURRENCY = Object.fromEntries(Object.entries(config.tokens).map(([code, id]) => [id, code as Currency]));
const OURS = new Set([config.fanOrders, config.exchange]);

/** Reads the exact transfers from the network's trial run of the very call that is about to be sent. */
export function movesOf(events: xdr.DiagnosticEvent[], me: string): Moves {
  const mine = new Map<Currency, bigint>(), others = new Map<Currency, bigint>();
  for (const { event } of events) {
    if (event.type.name !== "contract" || !event.contractId) continue;
    const currency = CURRENCY[StrKey.encodeContract(event.contractId.toBytes())];
    const { topics, data } = event.body.v0;
    if (!currency || topics.length < 3 || scValToNative(topics[0]) !== "transfer") continue;
    const from = scValToNative(topics[1]), to = scValToNative(topics[2]), value = scValToNative(data);
    const amount = BigInt(typeof value === "object" ? value.amount : value);
    if (from === me) mine.set(currency, (mine.get(currency) ?? 0n) - amount);
    if (to === me) mine.set(currency, (mine.get(currency) ?? 0n) + amount);
    if (OURS.has(from) && !OURS.has(to) && to !== me) others.set(currency, (others.get(currency) ?? 0n) + amount);
  }
  const list = [...mine].map(([currency, amount]) => ({ currency, amount }));
  return {
    pay: list.filter((m) => m.amount < 0n).map((m) => ({ ...m, amount: -m.amount })),
    get: list.filter((m) => m.amount > 0n),
    others: [...others].map(([currency, amount]) => ({ currency, amount })),
  };
}
