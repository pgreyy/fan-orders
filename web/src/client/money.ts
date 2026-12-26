"use client";
import config from "../config/testnet.json";
import { RATES, inCurrency, plain, type Currency } from "../ui/money";
import { act, balance, quoteIn, type Hints } from "./account";
import { Say } from "./api";
import { confirmMoney } from "./Confirm";
import type { Money } from "./moves";

/** Pays dollars that an order needs, in the chosen currency. The exchange may take the shown price plus 1%. */
export async function pay(what: "join" | "postage" | "deposit", me: string, order: string, usd: number, currency: Currency,
  extra: { quantities?: number[] } = {}, hints: Hints = {}) {
  const order_id = BigInt(order), amount = BigInt(Math.round(usd));
  const short = async () => {
    const [have, need] = await Promise.all([
      balance(currency, me), currency === "USD" ? amount : quoteIn(currency, amount)]);
    return need > have ? plain(Number(need - have) / 1e7, currency) : undefined;
  };
  const with_ = { ...hints, short };
  if (currency === "USD") {
    if (what === "join") return act("orders", "join", { order_id, fan: me, quantities: extra.quantities }, with_);
    if (what === "postage") return act("orders", "pay_postage", { order_id, fan: me }, with_);
    return act("orders", "fund_deposit", { order_id, from: me, amount }, with_);
  }
  const token_in = config.tokens[currency];
  const max_in = BigInt(Math.ceil(usd * RATES[currency] * 1.01));
  if (what === "join") return act("exchange", "join_with", { fan: me, token_in, max_in, order_id, quantities: extra.quantities }, with_);
  if (what === "postage") return act("exchange", "postage_with", { fan: me, token_in, max_in, order_id }, with_);
  return act("exchange", "deposit_with", { from: me, token_in, max_in, order_id, amount }, with_);
}

export const changeBack = (me: string, currency: Currency, dollars: bigint, hints?: Hints) =>
  act("exchange", "change_back", {
    from: me, token_out: config.tokens[currency], usd_amount: dollars,
    min_out: BigInt(Math.floor(Number(dollars) * RATES[currency] * 0.99)),
  }, hints);

/** Whether money this person collects is changed in the same step: one confirm for Google users, one fingerprint for the others. */
export const changesItself = (me: string | undefined, receive: Currency) => !!me && receive !== "USD";

export interface Got { dollars: number; change?: { code: Currency; amount: number }; failed?: boolean }
/** Collects money from an order and changes the dollars that arrived to the currency they picked. When the second part fails, the dollars stay. */
export async function collect(me: string, receive: Currency, hints: Hints, work: (hints: Hints) => Promise<unknown>): Promise<Got> {
  const auto = changesItself(me, receive);
  let dollars = 0n;
  await work({ ...hints, approve: async (moves, ask) => {
    const got = moves.get.find((money) => money.currency === "USD")?.amount ?? 0n;
    if (auto && got && me.startsWith("G")) await confirmMoney(moves, { currency: receive, amount: inCurrency(got, receive) });
    else await ask();
    dollars += got;
  } });
  if (!auto || !dollars) return { dollars: Number(dollars) };
  const amount = inCurrency(dollars, receive);
  const is = (list: Money[], currency: Currency, much: bigint) => list.length === 1 && list[0].currency === currency && list[0].amount === much;
  for (let attempt = 1; ; attempt++) {
    try {
      await act("exchange", "change_back", { from: me, token_out: config.tokens[receive], usd_amount: dollars, min_out: amount }, {
        waiting: hints.waiting,
        // Already confirmed, as long as it is exactly what was shown.
        approve: async (moves, ask) => { if (!is(moves.pay, "USD", dollars) || !is(moves.get, receive, amount)) await ask(); },
      });
      return { dollars: Number(dollars), change: { code: receive, amount: Number(amount) } };
    } catch (error) {
      // The network can take a moment to show the refund.
      if (!(error instanceof Say && error.message.startsWith("You need")) || attempt === 6) return { dollars: Number(dollars), failed: true };
      await new Promise((resolve) => setTimeout(resolve, 1_500));
    }
  }
}

/** Leaves an order. The refund and the change are one call, so either both happen or neither does. */
export async function leave(me: string, receive: Currency, order: string, dollars: number, hints: Hints): Promise<Got> {
  const order_id = BigInt(order);
  if (receive === "USD") {
    await act("orders", "leave", { order_id, fan: me }, hints);
    return { dollars };
  }
  const min_out = inCurrency(BigInt(dollars), receive);
  const amount = await act("exchange", "leave_with", { fan: me, token_out: config.tokens[receive], min_out, order_id }, hints);
  return { dollars, change: { code: receive, amount: Number(amount ?? min_out) } };
}
