import "server-only";
import { Account, Address, Contract, TransactionBuilder, rpc, scValToNative, xdr } from "@stellar/stellar-sdk";
import { revalidateTag, unstable_cache } from "next/cache";
import { cache } from "react";
import config from "../config/testnet.json";
import type { BackerFacts, FanFacts, OrderFacts, RecordFacts } from "../ui/facts";
import type { Currency, Purse } from "../ui/money";

const server = new rpc.Server(config.rpcUrl);

async function retry<T>(call: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await call();
    } catch (error) {
      if (attempt === 4) throw error;
      await new Promise((resolve) => setTimeout(resolve, 250 * attempt));
    }
  }
}

const sym = (text: string) => xdr.ScVal.scvSymbol(text);
const u64 = (id: string | number) => xdr.ScVal.scvU64(BigInt(id));
const person = (address: string) => new Address(address).toScVal();
const dataKey = (contract: string, parts: xdr.ScVal[]) => xdr.LedgerKey.contractData(new xdr.LedgerKeyContractData({
  contract: new Address(contract).toScAddress(), key: xdr.ScVal.scvVec(parts), durability: xdr.ContractDataDurability.persistent,
}));

/** Reads entries straight from the ledger, up to 200 a request, in the order asked for. */
async function read(keys: xdr.LedgerKey[]): Promise<unknown[]> {
  const found = new Map<string, unknown>();
  for (let i = 0; i < keys.length; i += 200) {
    const { entries } = await retry(() => server.getLedgerEntries(...keys.slice(i, i + 200)));
    for (const entry of entries) {
      if (entry.val.type === "contractData") found.set(entry.key.toXdr("base64"), scValToNative(entry.val.contractData.val));
    }
  }
  return keys.map((key) => found.get(key.toXdr("base64")));
}

const hex = (bytes: Uint8Array | null | undefined) => (bytes ? Buffer.from(bytes).toString("hex") : null);

function toOrder(id: string, o: any): OrderFacts {
  const { terms } = o;
  return {
    id, organiser: o.organiser, status: Number(o.status), depositBps: o.deposit_bps,
    items: terms.items.map((item: any) => ({
      price: Number(item.price), shipping: Number(item.group_shipping), max: item.max_quantity,
    })),
    minimum: terms.min_units, deadline: Number(terms.join_deadline), shipBy: Number(terms.ship_by),
    fee: Number(terms.fee_per_unit), maxPostage: Number(terms.max_postage),
    sold: o.sold, units: o.units, purchase: Number(o.purchase), shipping: Number(o.shipping),
    shippingReturned: Number(o.shipping_returned), depositRequired: Number(o.deposit_required),
    organiserDeposit: Number(o.organiser_deposit), backerDeposit: Number(o.backer_deposit),
    depositLeft: Number(o.deposit_left), waitingPurchase: Number(o.waiting_purchase),
    unsettled: o.unsettled, settled: o.settled, tracked: o.tracked, postageOutstanding: o.postage_outstanding,
    postageReleased: Number(o.postage_released), completedParcels: o.completed_parcels,
    refundReason: Number(o.refund_reason), defaultScanning: o.default_scanning, defaultedAt: Number(o.defaulted_at),
    held: Number(o.money_in - o.money_out), backerRewards: Number(o.backer_rewards),
    receipt: hex(o.receipt_hash), boxPhoto: hex(o.box_photo_hash), boxConfirmed: o.box_confirmed,
    extension: {
      shipBy: Number(o.extension.new_ship_by), approvedUnits: o.extension.approved_units, granted: o.extension.granted,
    },
    lockUntil: Number(terms.join_deadline + terms.lock_deposit),
  };
}

const toFan = (address: string, f: any): FanFacts => ({
  address, quantities: f.quantities, units: f.units, purchase: Number(f.purchase),
  organiserFee: Number(f.organiser_fee), appFee: Number(f.app_fee), postage: Number(f.postage),
  postageRequestedAt: Number(f.postage_requested_at), postagePaid: f.postage_paid, postageReleased: f.postage_released,
  parcel: Number(f.parcel), trackingHash: hex(f.tracking_hash), trackedAt: Number(f.tracked_at), deliveredAt: Number(f.delivered_at),
  disputedAt: Number(f.disputed_at), approvedExtension: f.approved_extension, refunded: Number(f.refunded),
  shippingReceived: Number(f.shipping_received),
});

/** Straight from the chain, never cached. */
export const fresh = {
  async orders(ids: string[]): Promise<(OrderFacts | null)[]> {
    const found = await read(ids.map((id) => dataKey(config.fanOrders, [sym("Order"), u64(id)])));
    return found.map((order, i) => (order ? toOrder(ids[i], order) : null));
  },
  async fans(id: string): Promise<FanFacts[]> {
    const [list] = await read([dataKey(config.fanOrders, [sym("Fans"), u64(id)])]);
    const addresses = (list as string[] | undefined) ?? [];
    const found = await read(addresses.map((a) => dataKey(config.fanOrders, [sym("Fan"), u64(id), person(a)])));
    return addresses.flatMap((address, i) => (found[i] ? [toFan(address, found[i])] : []));
  },
  /** The backers of each order. */
  async backers(ids: string[]): Promise<BackerFacts[][]> {
    const found = await read(ids.map((id) => dataKey(config.fanOrders, [sym("Backers"), u64(id)])));
    return found.map((list) => ((list as any[] | undefined) ?? []).map((b) => ({ address: b.address, amount: Number(b.amount), paid: Number(b.paid) })));
  },
  /** One person's part in many orders. */
  async parts(address: string, ids: string[]): Promise<(FanFacts | null)[]> {
    const found = await read(ids.map((id) => dataKey(config.fanOrders, [sym("Fan"), u64(id), person(address)])));
    return found.map((fan) => (fan ? toFan(address, fan) : null));
  },
  async record(address: string): Promise<RecordFacts> {
    const [record, open, flag] = await read(["Record", "OpenPurchase", "IdFlag"].map((name) =>
      dataKey(config.fanOrders, [sym(name), person(address)]))) as [any, bigint | undefined, bigint | undefined];
    const largest = Number(record?.largest_completed ?? 0);
    return {
      finished: record?.completed_orders ?? 0, largest, defaulted: record?.defaulted ?? false,
      cap: Math.min(5_000e7, Math.max(500e7, largest * 2)), running: Number(open ?? 0), idUntil: Number(flag ?? 0),
    };
  },
};

/** Ten second cache. The time slot in the key means nothing older is ever served. */
const slot = () => Math.floor(Date.now() / 10_000);
const cached = <T>(name: string, tag: string, load: () => Promise<T>) =>
  unstable_cache(load, [config.fanOrders, name, String(slot())], { revalidate: 20, tags: [tag, "chain"] })();

export const getOrders = cache(async (ids: string[]) => ids.length
  ? new Map((await cached(`orders:${ids.join()}`, "orders", () => fresh.orders(ids))).flatMap((o) => (o ? [[o.id, o]] : [])))
  : new Map<string, OrderFacts>());
export const getOrder = cache(async (id: string) => (await cached(`order:${id}`, `order-${id}`, () => fresh.orders([id])))[0]);
export const getFans = cache((id: string) => cached(`fans:${id}`, `order-${id}`, () => fresh.fans(id)));
export const getBackers = cache((id: string) => cached(`backers:${id}`, `order-${id}`, async () => (await fresh.backers([id]))[0]));
export const getRecord = cache((address: string) => cached(`record:${address}`, `person-${address}`, () => fresh.record(address)));

export function forget(id: string, people: string[] = []) {
  for (const tag of ["orders", `order-${id}`, ...people.map((p) => `person-${p}`)]) revalidateTag(tag, { expire: 0 });
}

/** What an account holds of one currency, in ten-millionths. */
export const balanceOf = cache(async (address: string, currency: keyof typeof config.tokens): Promise<number> => {
  const tx = new TransactionBuilder(new Account("GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF", "0"), { fee: "100", networkPassphrase: config.passphrase })
    .addOperation(new Contract(config.tokens[currency]).call("balance", person(address))).setTimeout(60).build();
  const result = await retry(() => server.simulateTransaction(tx));
  return rpc.Api.isSimulationSuccess(result) ? Number(scValToNative(result.result!.retval)) : 0;
});

/** What they can pay with: the picked currency, and dollars. */
export async function purseOf(address: string, code: Currency): Promise<Purse> {
  const [own, dollars] = await Promise.all([balanceOf(address, code), balanceOf(address, "USD")]);
  return { code, own, dollars };
}
