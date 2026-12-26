/** What the contract says, in plain numbers. Money is in ten-millionths of a dollar. */
export const Status = { Open: 0, Active: 1, Refunding: 2, Refunded: 3, Defaulted: 4, Closed: 5 } as const;
export const Parcel = { Waiting: 0, Posted: 1, Disputed: 2, Completed: 3, Refunded: 4, Lapsed: 5 } as const;

export interface OrderFacts {
  id: string; organiser: string; status: number; depositBps: number;
  items: { price: number; shipping: number; max: number }[];
  minimum: number; deadline: number; shipBy: number; fee: number; maxPostage: number;
  sold: number[]; units: number; purchase: number; shipping: number; shippingReturned: number;
  depositRequired: number; organiserDeposit: number; backerDeposit: number; depositLeft: number; waitingPurchase: number;
  unsettled: number; settled: number; tracked: number; postageOutstanding: number; postageReleased: number;
  completedParcels: number; refundReason: number; defaultScanning: boolean; defaultedAt: number;
  /** What the order still holds, and the part of it that backers earned. */
  held: number; backerRewards: number;
  receipt: string | null; boxPhoto: string | null; boxConfirmed: boolean;
  extension: { shipBy: number; approvedUnits: number; granted: boolean };
}
export interface FanFacts {
  address: string; quantities: number[]; units: number; purchase: number; organiserFee: number; appFee: number;
  postage: number; postageRequestedAt: number; postagePaid: boolean; postageReleased: boolean; parcel: number;
  trackingHash: string | null; trackedAt: number; deliveredAt: number; disputedAt: number; approvedExtension: boolean; refunded: number;
  /** Group shipping that already came back to this fan. */
  shippingReceived: number;
}
export interface RecordFacts {
  finished: number; largest: number; defaulted: boolean; cap: number; running: number; idUntil: number;
}

export const usd = (units: number) => units / 1e7;
/** What one of an item costs in all, the same sum the contract makes. */
export function quote(o: Pick<OrderFacts, "items" | "fee">, quantities: number[]) {
  const sum = (f: (item: OrderFacts["items"][number]) => number) =>
    o.items.reduce((total, item, i) => total + f(item) * (quantities[i] ?? 0), 0);
  const units = quantities.reduce((a, b) => a + b, 0);
  const goods = sum((item) => item.price), shipping = sum((item) => item.shipping);
  const appFee = Math.floor(((goods + shipping) * 200) / 10_000), fee = o.fee * units;
  return { units, goods, shipping, fee, appFee, purchase: goods + shipping, total: goods + shipping + fee + appFee };
}
export const places = (o: OrderFacts) => o.items.reduce((n, item) => n + item.max, 0);
export const placesLeft = (o: OrderFacts) => o.items.reduce((n, item, i) => n + item.max - o.sold[i], 0);
/** The least that comes back if the organiser vanishes. */
export function least(o: OrderFacts, quantities: number[]) {
  const q = quote(o, quantities);
  const bps = o.status === Status.Open ? o.depositBps
    : o.unsettled ? Math.min(10_000, Math.floor((o.depositLeft * 10_000) / Math.max(1, o.waitingPurchase))) : o.depositBps;
  return Math.floor((q.purchase * bps) / 10_000) + q.fee + q.appFee;
}
export const depositNeeded = (purchase: number, bps: number) => Math.ceil((purchase * bps) / 10_000);
export const depositBpsFor = (finished: number) => (finished < 10 ? 8_000 : finished < 20 ? 7_000 : 6_000);
/** A fan who did not pay postage in time has lost protection. */
export const lapsed = (fan: FanFacts, now: number, payPostage: number) =>
  fan.postageRequestedAt > 0 && !fan.postagePaid && now >= fan.postageRequestedAt + payPostage;

/* What a refund pays, the same sums the contract makes. */
const sum = <T,>(list: T[], f: (one: T) => number) => list.reduce((total, one) => total + f(one), 0);
const fees = (fan: FanFacts) => fan.organiserFee + fan.appFee;
const shippingPart = (o: OrderFacts, fan: FanFacts) =>
  o.shipping ? Math.floor((o.shippingReturned * quote(o, fan.quantities).shipping) / o.shipping) : 0;
const net = (o: OrderFacts, fan: FanFacts) => fan.purchase - shippingPart(o, fan);
/** Returned group shipping that this fan gets with the next payment. */
export const shippingOwed = (o: OrderFacts, fan: FanFacts) => shippingPart(o, fan) - fan.shippingReceived;
export const paidIn = (fan: FanFacts) => fan.purchase + fees(fan) + (fan.postagePaid ? fan.postage : 0);
/** Called off before anything was posted: everything comes back. */
export const wholeRefund = (fan: FanFacts) => paidIn(fan) - fan.shippingReceived;
export const wholeRefunds = (fans: FanFacts[]) => sum(fans.filter((fan) => fan.parcel !== Parcel.Refunded), wholeRefund);
/** Without the parcel: a fair share of the deposit, the fees, and postage that wasn't spent. `gone` is purchase money that lost protection. */
export function depositRefund(o: OrderFacts, fan: FanFacts, gone = 0) {
  const mine = net(o, fan), group = Math.max(o.waitingPurchase - gone, mine, 1);
  return Math.min(mine, Math.floor((o.depositLeft * mine) / group)) + fees(fan) + shippingOwed(o, fan)
    + (fan.postagePaid && !fan.postageReleased ? fan.postage : 0);
}
/** Everyone who is still waiting when the organiser never posts. */
export function lateRefunds(o: OrderFacts, fans: FanFacts[], now: number, payPostage: number) {
  const waiting = fans.filter((fan) => fan.parcel === Parcel.Waiting), out = (fan: FanFacts) => lapsed(fan, o.defaultedAt || now, payPostage);
  const gone = sum(waiting.filter(out), (fan) => net(o, fan));
  const one = (fan: FanFacts) => (out(fan) ? fees(fan) + shippingOwed(o, fan) : depositRefund(o, fan, gone));
  return { one, all: sum(waiting, one) };
}
/** What the organiser gets when the order is finished. Backers are paid first. */
export const depositBack = (o: OrderFacts) => o.held - Math.min(o.depositLeft, o.backerDeposit) - o.backerRewards;
/** What the organiser gives back to cancel. */
export const cancelCost = (o: OrderFacts) => o.purchase - o.shippingReturned + o.postageReleased;
