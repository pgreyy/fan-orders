"use client";
import config from "../config/testnet.json";
import { RATES, plain, type Currency } from "../ui/money";
import { act, balance, quoteIn, type Hints } from "./account";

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
