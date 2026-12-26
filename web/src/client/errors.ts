import config from "../config/testnet.json";
import { Say } from "./api";

export const NOTHING_MOVED = "That didn't go through and no money moved. Try again.";
const ORDERS: Record<number, string> = {
  6: "Took fans' money and disappeared. Can't run orders any more.",
  9: "This order has moved on. Look at the page again.",
  10: "This order has closed.",
  11: "You're already in this order.",
  12: "Someone took the last place just before you.",
  13: "This order can't take more money right now.",
  14: "Someone took the last place just before you.",
  16: "The time for that has passed.",
  19: "Backers can put in at most a quarter of the deposit. Try a smaller amount.",
  20: "This order has all the backers it can take.",
  28: "Add the courier and number for the last group first.",
  39: "This is your own order, so you can't join it.",
};

/** Turns what the contract answered into a sentence. `at` is the time to wait for, `short` the missing amount. */
export function explain(raw: string, at?: string, short?: string): Say {
  const all = [...raw.matchAll(/contract:(C[A-Z2-7]{55}), topics:\[error, Error\(Contract, #(\d+)\)/g)];
  const from = (id: string) => all.find((m) => m[1] === id)?.[2];
  const only = /Error\(Contract, #(\d+)\)/.exec(raw)?.[1];
  const orders = Number(from(config.fanOrders)), exchange = Number(from(config.exchange));
  const token = all.some((m) => (Object.values(config.tokens) as string[]).includes(m[1]));
  // The test currencies say 100 when a balance is too small. The network often sends only that number.
  if (token || only === "100" || /balance is not sufficient|insufficient balance/i.test(raw)) {
    return new Say(short ? `You need ${short} more. Add test money first.` : "You need more test money first.");
  }
  // The exchange numbers its errors from 1 too, so an inner fan-orders error counts first.
  if (orders === 15 || (!all.length && only === "15")) {
    return new Say(at ? `It's too soon for that. Try again after ${at}.` : "It's too soon for that. Try again later.");
  }
  if (ORDERS[orders]) return new Say(ORDERS[orders]);
  if (exchange === 4 || (!all.length && only === "4")) return new Say("The rate just moved. Check the new price and try again.");
  if (!all.length && only && ORDERS[Number(only)]) return new Say(ORDERS[Number(only)]);
  return new Say(NOTHING_MOVED);
}
