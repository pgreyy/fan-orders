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
  completedParcels: number; refundReason: number; defaultScanning: boolean;
  receipt: string | null; boxPhoto: string | null; boxConfirmed: boolean;
  extension: { shipBy: number; approvedUnits: number; granted: boolean };
}
export interface FanFacts {
  address: string; quantities: number[]; units: number; purchase: number; organiserFee: number; appFee: number;
  postage: number; postageRequestedAt: number; postagePaid: boolean; postageReleased: boolean; parcel: number;
  trackingHash: string | null; trackedAt: number; deliveredAt: number; disputedAt: number; approvedExtension: boolean; refunded: number;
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
