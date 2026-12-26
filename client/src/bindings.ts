import { Buffer } from "buffer";
import { Address } from "@stellar/stellar-sdk";
import {
  AssembledTransaction,
  Client as ContractClient,
  ClientOptions as ContractClientOptions,
  MethodOptions,
  Result,
  Spec as ContractSpec,
} from "@stellar/stellar-sdk/contract";
import type {
  u32,
  i32,
  u64,
  i64,
  u128,
  i128,
  u256,
  i256,
  Option,
  Timepoint,
  Duration,
} from "@stellar/stellar-sdk/contract";
export * from "@stellar/stellar-sdk";
export * as contract from "@stellar/stellar-sdk/contract";
export * as rpc from "@stellar/stellar-sdk/rpc";

if (typeof window !== "undefined") {
  //@ts-ignore Buffer exists
  window.Buffer = window.Buffer || Buffer;
}





export interface Fan {
  app_fee: i128;
  approved_extension: boolean;
  delivered_at: u64;
  disputed_at: u64;
  /**
 * Fees still locked for this fan. Zero once released or refunded.
 */
organiser_fee: i128;
  parcel: Parcel;
  postage: i128;
  postage_paid: boolean;
  postage_released: boolean;
  /**
 * Zero until postage is requested.
 */
postage_requested_at: u64;
  purchase: i128;
  quantities: Array<u32>;
  /**
 * Total refunded to this fan.
 */
refunded: i128;
  shipping: i128;
  shipping_received: i128;
  tracked_at: u64;
  tracking_hash: Option<Buffer>;
  units: u32;
}


export interface Item {
  group_shipping: i128;
  max_quantity: u32;
  price: i128;
}

export const Errors = {
  1: {message:"BadConfig"},
  2: {message:"BadTerms"},
  3: {message:"TokenNotAllowed"},
  4: {message:"FeeTooHigh"},
  5: {message:"NoValidId"},
  6: {message:"OrganiserDefaulted"},
  7: {message:"OrderNotFound"},
  8: {message:"FanNotFound"},
  9: {message:"WrongStatus"},
  10: {message:"JoiningClosed"},
  11: {message:"AlreadyJoined"},
  12: {message:"BadQuantity"},
  13: {message:"OverCap"},
  14: {message:"OrderFull"},
  15: {message:"TooEarly"},
  16: {message:"TooLate"},
  17: {message:"MinimumNotMet"},
  18: {message:"BadAmount"},
  19: {message:"BackersOverLimit"},
  20: {message:"TooManyBackers"},
  21: {message:"BadBatch"},
  22: {message:"ParcelNotWaiting"},
  23: {message:"ParcelNotPosted"},
  24: {message:"ParcelNotDisputed"},
  25: {message:"PostageAlreadyRequested"},
  26: {message:"PostageNotDue"},
  27: {message:"PostageNotPaid"},
  28: {message:"PostageBatchLocked"},
  29: {message:"AlreadyDelivered"},
  30: {message:"AlreadyPosting"},
  31: {message:"NotProtected"},
  32: {message:"ExtensionUsed"},
  33: {message:"NoExtension"},
  34: {message:"AlreadyApproved"},
  35: {message:"NotSettled"},
  36: {message:"NothingToPay"},
  37: {message:"DefaultInProgress"},
  38: {message:"NotEnoughHeld"},
  39: {message:"OrganiserCannotJoin"},
  40: {message:"NoBoxPhoto"},
  41: {message:"BoxNotConfirmed"}
}


export interface Order {
  backer_deposit: i128;
  /**
 * Backers' part of the organiser fee, held until close.
 */
backer_rewards: i128;
  /**
 * Set by the attestor. Home postage can only be requested afterwards.
 */
box_confirmed: boolean;
  box_photo_hash: Option<Buffer>;
  completed_parcels: u32;
  completed_purchase: i128;
  /**
 * Position in the fan list for batched payouts.
 */
cursor: u32;
  /**
 * True while a default is still removing parcels that lost protection.
 */
default_scanning: boolean;
  defaulted_at: u64;
  deposit_bps: u32;
  deposit_left: i128;
  deposit_required: i128;
  extension: Extension;
  money_in: i128;
  money_out: i128;
  organiser: string;
  organiser_deposit: i128;
  /**
 * Parcels with released postage and no tracking yet.
 */
postage_outstanding: u32;
  postage_released: i128;
  purchase: i128;
  receipt_hash: Option<Buffer>;
  refund_reason: RefundReason;
  settled: u32;
  shipping: i128;
  shipping_returned: i128;
  /**
 * Units sold per item.
 */
sold: Array<u32>;
  status: Status;
  terms: Terms;
  /**
 * Parcels with tracking, settled ones included. Rejected tracking is taken out.
 */
tracked: u32;
  units: u32;
  unsettled: u32;
  /**
 * Purchase money of fans whose parcels are not settled yet.
 */
waiting_purchase: i128;
}


export interface Quote {
  app_fee: i128;
  organiser_fee: i128;
  purchase: i128;
  shipping: i128;
  total: i128;
  units: u32;
}


/**
 * What the organiser sets when opening an order. Never changes afterwards,
 * apart from the ship-by date through an approved extension.
 */
export interface Terms {
  fee_per_unit: i128;
  items: Array<Item>;
  join_deadline: u64;
  /**
 * Time to lock the deposit after the join deadline, in seconds.
 */
lock_deposit: u64;
  max_postage: i128;
  min_units: u32;
  ship_by: u64;
  token: string;
}


export interface Backer {
  address: string;
  amount: i128;
  /**
 * What came back when the order ended, with earnings. Zero until then.
 */
paid: i128;
}


export interface Config {
  /**
 * Receives the app fee of completed parcels.
 */
app_wallet: string;
  /**
 * Marks organiser ID flags and deliveries.
 */
attestor: string;
  /**
 * True when the windows differ from the standard ones (demo deployment).
 */
demo_windows: boolean;
  /**
 * Decides disputes.
 */
resolver: string;
  /**
 * Tokens an order may use. All have 7 decimals.
 */
tokens: Array<string>;
  windows: Windows;
}

export enum Parcel {
  Waiting = 0,
  Posted = 1,
  Disputed = 2,
  Completed = 3,
  Refunded = 4,
  Lapsed = 5,
}


export interface Record {
  completed_orders: u32;
  defaulted: boolean;
  largest_completed: i128;
}

export enum Status {
  Open = 0,
  Active = 1,
  Refunding = 2,
  Refunded = 3,
  Defaulted = 4,
  Closed = 5,
}


/**
 * Time windows in seconds. They are fixed when the contract is deployed.
 */
export interface Windows {
  /**
 * Time after the ship-by date before a default can be declared.
 */
default_grace: u64;
  /**
 * Time after "marked delivered" when a parcel completes by itself.
 */
delivered_complete: u64;
  /**
 * Time after tracking when an undelivered parcel can be disputed.
 */
dispute_from: u64;
  /**
 * Shortest time an order can give for locking the deposit after the join deadline.
 */
lock_deposit: u64;
  /**
 * Longest extension of the ship-by date.
 */
max_extension: u64;
  /**
 * Time a fan has to pay home postage after it is requested.
 */
pay_postage: u64;
  /**
 * Time the resolver has to decide a dispute.
 */
resolve: u64;
  /**
 * Time after tracking when a parcel never marked delivered is refunded.
 */
undelivered_refund: u64;
}


export interface Tracking {
  fan: string;
  hash: Buffer;
}


export interface Extension {
  approved_units: u32;
  granted: boolean;
  /**
 * Zero until the organiser proposes the one allowed extension.
 */
new_ship_by: u64;
}

export enum RefundReason {
  None = 0,
  MinimumMissed = 1,
  DepositMissed = 2,
  Cancelled = 3,
}


export interface PostageRequest {
  amount: i128;
  fan: string;
}

































export interface Client {
  /**
   * Construct and simulate a join transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * A fan joins with one quantity per item and pays everything up front.
   */
  join: ({order_id, fan, quantities}: {order_id: u64, fan: string, quantities: Array<u32>}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a leave transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Full refund for a fan who changes their mind before the join deadline.
   */
  leave: ({order_id, fan}: {order_id: u64, fan: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a quote transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  quote: ({order_id, quantities}: {order_id: u64, quantities: Array<u32>}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Quote>>>

  /**
   * Construct and simulate a get_fan transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_fan: ({order_id, fan}: {order_id: u64, fan: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Fan>>>

  /**
   * Construct and simulate a id_flag transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  id_flag: ({organiser}: {organiser: string}, options?: MethodOptions) => Promise<AssembledTransaction<u64>>

  /**
   * Construct and simulate a get_fans transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_fans: ({order_id}: {order_id: u64}, options?: MethodOptions) => Promise<AssembledTransaction<Array<string>>>

  /**
   * Construct and simulate a credit_of transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  credit_of: ({token, owner}: {token: string, owner: string}, options?: MethodOptions) => Promise<AssembledTransaction<i128>>

  /**
   * Construct and simulate a get_order transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_order: ({order_id}: {order_id: u64}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Order>>>

  /**
   * Construct and simulate a get_config transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_config: (options?: MethodOptions) => Promise<AssembledTransaction<Config>>

  /**
   * Construct and simulate a last_order transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Number of the newest order. The first number is set at deployment.
   */
  last_order: (options?: MethodOptions) => Promise<AssembledTransaction<u64>>

  /**
   * Construct and simulate a open_order transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  open_order: ({organiser, terms}: {organiser: string, terms: Terms}, options?: MethodOptions) => Promise<AssembledTransaction<Result<u64>>>

  /**
   * Construct and simulate a close_order transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Anyone, once every parcel is settled. Backers are paid first, then the
   * organiser.
   */
  close_order: ({order_id}: {order_id: u64}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a confirm_box transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Attestor only. Confirms the box behind the recorded photo hash arrived.
   * Home postage can be requested from then on.
   */
  confirm_box: ({order_id}: {order_id: u64}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a get_backers transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_backers: ({order_id}: {order_id: u64}, options?: MethodOptions) => Promise<AssembledTransaction<Array<Backer>>>

  /**
   * Construct and simulate a pay_postage transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  pay_postage: ({order_id, fan}: {order_id: u64, fan: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a set_id_flag transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Attestor only. Stores a flag and expiry, no personal data. Zero revokes.
   */
  set_id_flag: ({organiser, valid_until}: {organiser: string, valid_until: u64}, options?: MethodOptions) => Promise<AssembledTransaction<null>>

  /**
   * Construct and simulate a cancel_order transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * The organiser cancels after release and before any parcel is posted, by
   * giving back all purchase money and any postage already released.
   * Fans are then refunded in full with `refund_batch`.
   */
  cancel_order: ({order_id}: {order_id: u64}, options?: MethodOptions) => Promise<AssembledTransaction<Result<i128>>>

  /**
   * Construct and simulate a claim_credit transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Anyone. Sends a payment that the token refused earlier to its owner.
   */
  claim_credit: ({token, to}: {token: string, to: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<i128>>>

  /**
   * Construct and simulate a fund_deposit transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * The organiser or a backer adds to the deposit. When it is complete, the
   * purchase money goes to the organiser in the same transaction.
   */
  fund_deposit: ({order_id, from, amount}: {order_id: u64, from: string, amount: i128}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Status>>>

  /**
   * Construct and simulate a lapse_parcel transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Anyone. Settles a parcel whose fan did not pay postage in time. The fan
   * loses protection for the purchase money and gets the locked fees back,
   * because fees are only earned by completed parcels.
   */
  lapse_parcel: ({order_id, fan}: {order_id: u64, fan: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a open_dispute transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  open_dispute: ({order_id, fan}: {order_id: u64, fan: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a pay_shipping transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Anyone. Pays fans their part of returned group shipping. Fans who are not
   * paid here get it automatically when their parcel settles.
   */
  pay_shipping: ({order_id, fans}: {order_id: u64, fans: Array<string>}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a refund_batch transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Anyone. Refunds up to `limit` fans when the minimum was missed, when the
   * deposit was not locked in time, or after a cancellation. Call again until
   * the order status is Refunded.
   */
  refund_batch: ({order_id, limit}: {order_id: u64, limit: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Status>>>

  /**
   * Construct and simulate a default_batch transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Anyone. Works through the fan list twice, `limit` fans per call. The first
   * pass settles parcels that had lost protection, so they do not dilute the
   * others. The second pass pays every protected fan without tracking.
   * Returns true when finished.
   */
  default_batch: ({order_id, limit}: {order_id: u64, limit: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<boolean>>>

  /**
   * Construct and simulate a organiser_cap transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Most purchase money the organiser's running orders may hold together.
   */
  organiser_cap: ({organiser}: {organiser: string}, options?: MethodOptions) => Promise<AssembledTransaction<i128>>

  /**
   * Construct and simulate a confirm_parcel transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * The fan confirms the parcel arrived. This also ends an open dispute.
   */
  confirm_parcel: ({order_id, fan}: {order_id: u64, fan: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a mark_delivered transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Attestor only.
   */
  mark_delivered: ({order_id, fans}: {order_id: u64, fans: Array<string>}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a record_receipt transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  record_receipt: ({order_id, hash}: {order_id: u64, hash: Buffer}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a complete_parcel transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Anyone. Completes a parcel 7 days after it was marked delivered.
   */
  complete_parcel: ({order_id, fan}: {order_id: u64, fan: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a declare_default transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Anyone. `waiting_fan` is any fan whose parcel is protected and still has
   * no tracking after the ship-by date plus the grace time.
   */
  declare_default: ({order_id, waiting_fan}: {order_id: u64, waiting_fan: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a reject_tracking transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Attestor only. Rejects false tracking of parcels not marked delivered. The
   * parcel waits for tracking again and the default rules apply to it. After a
   * default the fan is refunded from the deposit right away instead.
   */
  reject_tracking: ({order_id, fans}: {order_id: u64, fans: Array<string>}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a release_postage transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Releases paid postage for up to 10 parcels. The next batch unlocks when
   * every parcel of the previous batch has tracking.
   */
  release_postage: ({order_id, fans}: {order_id: u64, fans: Array<string>}, options?: MethodOptions) => Promise<AssembledTransaction<Result<i128>>>

  /**
   * Construct and simulate a request_postage transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  request_postage: ({order_id, requests}: {order_id: u64, requests: Array<PostageRequest>}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a resolve_dispute transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Resolver only, inside the decision window.
   */
  resolve_dispute: ({order_id, fan, refund}: {order_id: u64, fan: string, refund: boolean}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a return_shipping transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * The organiser gives back unused group shipping. It has to happen before
   * the first parcel is posted or settled, so every fan gets a fair part.
   */
  return_shipping: ({order_id, amount}: {order_id: u64, amount: i128}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a submit_tracking transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  submit_tracking: ({order_id, parcels}: {order_id: u64, parcels: Array<Tracking>}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a timeout_dispute transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Anyone, when the resolver made no decision in time. The organiser wins if
   * the parcel was marked delivered, otherwise the fan is refunded.
   */
  timeout_dispute: ({order_id, fan}: {order_id: u64, fan: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a organiser_record transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  organiser_record: ({organiser}: {organiser: string}, options?: MethodOptions) => Promise<AssembledTransaction<Record>>

  /**
   * Construct and simulate a record_box_photo transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * A new photo has to be confirmed again.
   */
  record_box_photo: ({order_id, hash}: {order_id: u64, hash: Buffer}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a approve_extension transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * A fan approves the proposed extension. It takes effect once fans holding
   * more than half of all units have approved.
   */
  approve_extension: ({order_id, fan}: {order_id: u64, fan: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<boolean>>>

  /**
   * Construct and simulate a propose_extension transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  propose_extension: ({order_id, new_ship_by}: {order_id: u64, new_ship_by: u64}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a deposit_needed_now transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Deposit the order needs at its current size.
   */
  deposit_needed_now: ({order_id}: {order_id: u64}, options?: MethodOptions) => Promise<AssembledTransaction<Result<i128>>>

  /**
   * Construct and simulate a refund_undelivered transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Anyone. Refunds a fan from the deposit when the parcel was never marked
   * delivered in the 90 days after tracking.
   */
  refund_undelivered: ({order_id, fan}: {order_id: u64, fan: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a guaranteed_refund_bps transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Live guaranteed refund for fans still waiting, in hundredths of a percent
   * of purchase money (10000 = 100%). Zero when nobody is waiting.
   */
  guaranteed_refund_bps: ({order_id}: {order_id: u64}, options?: MethodOptions) => Promise<AssembledTransaction<Result<u32>>>

  /**
   * Construct and simulate a organiser_open_purchase transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Purchase money of all the organiser's orders not Closed or Refunded.
   */
  organiser_open_purchase: ({organiser}: {organiser: string}, options?: MethodOptions) => Promise<AssembledTransaction<i128>>

}
export class Client extends ContractClient {
  static async deploy<T = Client>(
        /** Constructor/Initialization Args for the contract's `__constructor` method */
        {attestor, resolver, app_wallet, tokens, windows, first_order}: {attestor: string, resolver: string, app_wallet: string, tokens: Array<string>, windows: Windows, first_order: u64},
    /** Options for initializing a Client as well as for calling a method, with extras specific to deploying. */
    options: MethodOptions &
      Omit<ContractClientOptions, "contractId"> & {
        /** The hash of the Wasm blob, which must already be installed on-chain. */
        wasmHash: Buffer | string;
        /** Salt used to generate the contract's ID. Passed through to {@link Operation.createCustomContract}. Default: random. */
        salt?: Buffer | Uint8Array;
        /** The format used to decode `wasmHash`, if it's provided as a string. */
        format?: "hex" | "base64";
      }
  ): Promise<AssembledTransaction<T>> {
    return ContractClient.deploy({attestor, resolver, app_wallet, tokens, windows, first_order}, options)
  }
  constructor(public readonly options: ContractClientOptions) {
    super(
      new ContractSpec([ "AAAAAAAAAERBIGZhbiBqb2lucyB3aXRoIG9uZSBxdWFudGl0eSBwZXIgaXRlbSBhbmQgcGF5cyBldmVyeXRoaW5nIHVwIGZyb250LgAAAARqb2luAAAAAwAAAAAAAAAIb3JkZXJfaWQAAAAGAAAAAAAAAANmYW4AAAAAEwAAAAAAAAAKcXVhbnRpdGllcwAAAAAD6gAAAAQAAAABAAAD6QAAAAIAAAfQAAAABUVycm9yAAAA",
        "AAAAAAAAAEZGdWxsIHJlZnVuZCBmb3IgYSBmYW4gd2hvIGNoYW5nZXMgdGhlaXIgbWluZCBiZWZvcmUgdGhlIGpvaW4gZGVhZGxpbmUuAAAAAAAFbGVhdmUAAAAAAAACAAAAAAAAAAhvcmRlcl9pZAAAAAYAAAAAAAAAA2ZhbgAAAAATAAAAAQAAA+kAAAACAAAH0AAAAAVFcnJvcgAAAA==",
        "AAAAAAAAAAAAAAAFcXVvdGUAAAAAAAACAAAAAAAAAAhvcmRlcl9pZAAAAAYAAAAAAAAACnF1YW50aXRpZXMAAAAAA+oAAAAEAAAAAQAAA+kAAAfQAAAABVF1b3RlAAAAAAAH0AAAAAVFcnJvcgAAAA==",
        "AAAAAAAAAAAAAAAHZ2V0X2ZhbgAAAAACAAAAAAAAAAhvcmRlcl9pZAAAAAYAAAAAAAAAA2ZhbgAAAAATAAAAAQAAA+kAAAfQAAAAA0ZhbgAAAAfQAAAABUVycm9yAAAA",
        "AAAAAAAAAAAAAAAHaWRfZmxhZwAAAAABAAAAAAAAAAlvcmdhbmlzZXIAAAAAAAATAAAAAQAAAAY=",
        "AAAAAAAAAAAAAAAIZ2V0X2ZhbnMAAAABAAAAAAAAAAhvcmRlcl9pZAAAAAYAAAABAAAD6gAAABM=",
        "AAAAAAAAAAAAAAAJY3JlZGl0X29mAAAAAAAAAgAAAAAAAAAFdG9rZW4AAAAAAAATAAAAAAAAAAVvd25lcgAAAAAAABMAAAABAAAACw==",
        "AAAAAAAAAAAAAAAJZ2V0X29yZGVyAAAAAAAAAQAAAAAAAAAIb3JkZXJfaWQAAAAGAAAAAQAAA+kAAAfQAAAABU9yZGVyAAAAAAAH0AAAAAVFcnJvcgAAAA==",
        "AAAAAAAAAAAAAAAKZ2V0X2NvbmZpZwAAAAAAAAAAAAEAAAfQAAAABkNvbmZpZwAA",
        "AAAAAAAAAEJOdW1iZXIgb2YgdGhlIG5ld2VzdCBvcmRlci4gVGhlIGZpcnN0IG51bWJlciBpcyBzZXQgYXQgZGVwbG95bWVudC4AAAAAAApsYXN0X29yZGVyAAAAAAAAAAAAAQAAAAY=",
        "AAAAAAAAAAAAAAAKb3Blbl9vcmRlcgAAAAAAAgAAAAAAAAAJb3JnYW5pc2VyAAAAAAAAEwAAAAAAAAAFdGVybXMAAAAAAAfQAAAABVRlcm1zAAAAAAAAAQAAA+kAAAAGAAAH0AAAAAVFcnJvcgAAAA==",
        "AAAAAAAAAFFBbnlvbmUsIG9uY2UgZXZlcnkgcGFyY2VsIGlzIHNldHRsZWQuIEJhY2tlcnMgYXJlIHBhaWQgZmlyc3QsIHRoZW4gdGhlCm9yZ2FuaXNlci4AAAAAAAALY2xvc2Vfb3JkZXIAAAAAAQAAAAAAAAAIb3JkZXJfaWQAAAAGAAAAAQAAA+kAAAACAAAH0AAAAAVFcnJvcgAAAA==",
        "AAAAAAAAAHNBdHRlc3RvciBvbmx5LiBDb25maXJtcyB0aGUgYm94IGJlaGluZCB0aGUgcmVjb3JkZWQgcGhvdG8gaGFzaCBhcnJpdmVkLgpIb21lIHBvc3RhZ2UgY2FuIGJlIHJlcXVlc3RlZCBmcm9tIHRoZW4gb24uAAAAAAtjb25maXJtX2JveAAAAAABAAAAAAAAAAhvcmRlcl9pZAAAAAYAAAABAAAD6QAAAAIAAAfQAAAABUVycm9yAAAA",
        "AAAAAAAAAAAAAAALZ2V0X2JhY2tlcnMAAAAAAQAAAAAAAAAIb3JkZXJfaWQAAAAGAAAAAQAAA+oAAAfQAAAABkJhY2tlcgAA",
        "AAAAAAAAAAAAAAALcGF5X3Bvc3RhZ2UAAAAAAgAAAAAAAAAIb3JkZXJfaWQAAAAGAAAAAAAAAANmYW4AAAAAEwAAAAEAAAPpAAAAAgAAB9AAAAAFRXJyb3IAAAA=",
        "AAAAAAAAAEhBdHRlc3RvciBvbmx5LiBTdG9yZXMgYSBmbGFnIGFuZCBleHBpcnksIG5vIHBlcnNvbmFsIGRhdGEuIFplcm8gcmV2b2tlcy4AAAALc2V0X2lkX2ZsYWcAAAAAAgAAAAAAAAAJb3JnYW5pc2VyAAAAAAAAEwAAAAAAAAALdmFsaWRfdW50aWwAAAAABgAAAAA=",
        "AAAAAAAAALxUaGUgb3JnYW5pc2VyIGNhbmNlbHMgYWZ0ZXIgcmVsZWFzZSBhbmQgYmVmb3JlIGFueSBwYXJjZWwgaXMgcG9zdGVkLCBieQpnaXZpbmcgYmFjayBhbGwgcHVyY2hhc2UgbW9uZXkgYW5kIGFueSBwb3N0YWdlIGFscmVhZHkgcmVsZWFzZWQuCkZhbnMgYXJlIHRoZW4gcmVmdW5kZWQgaW4gZnVsbCB3aXRoIGByZWZ1bmRfYmF0Y2hgLgAAAAxjYW5jZWxfb3JkZXIAAAABAAAAAAAAAAhvcmRlcl9pZAAAAAYAAAABAAAD6QAAAAsAAAfQAAAABUVycm9yAAAA",
        "AAAAAAAAAERBbnlvbmUuIFNlbmRzIGEgcGF5bWVudCB0aGF0IHRoZSB0b2tlbiByZWZ1c2VkIGVhcmxpZXIgdG8gaXRzIG93bmVyLgAAAAxjbGFpbV9jcmVkaXQAAAACAAAAAAAAAAV0b2tlbgAAAAAAABMAAAAAAAAAAnRvAAAAAAATAAAAAQAAA+kAAAALAAAH0AAAAAVFcnJvcgAAAA==",
        "AAAAAAAAAIVUaGUgb3JnYW5pc2VyIG9yIGEgYmFja2VyIGFkZHMgdG8gdGhlIGRlcG9zaXQuIFdoZW4gaXQgaXMgY29tcGxldGUsIHRoZQpwdXJjaGFzZSBtb25leSBnb2VzIHRvIHRoZSBvcmdhbmlzZXIgaW4gdGhlIHNhbWUgdHJhbnNhY3Rpb24uAAAAAAAADGZ1bmRfZGVwb3NpdAAAAAMAAAAAAAAACG9yZGVyX2lkAAAABgAAAAAAAAAEZnJvbQAAABMAAAAAAAAABmFtb3VudAAAAAAACwAAAAEAAAPpAAAH0AAAAAZTdGF0dXMAAAAAB9AAAAAFRXJyb3IAAAA=",
        "AAAAAAAAAMFBbnlvbmUuIFNldHRsZXMgYSBwYXJjZWwgd2hvc2UgZmFuIGRpZCBub3QgcGF5IHBvc3RhZ2UgaW4gdGltZS4gVGhlIGZhbgpsb3NlcyBwcm90ZWN0aW9uIGZvciB0aGUgcHVyY2hhc2UgbW9uZXkgYW5kIGdldHMgdGhlIGxvY2tlZCBmZWVzIGJhY2ssCmJlY2F1c2UgZmVlcyBhcmUgb25seSBlYXJuZWQgYnkgY29tcGxldGVkIHBhcmNlbHMuAAAAAAAADGxhcHNlX3BhcmNlbAAAAAIAAAAAAAAACG9yZGVyX2lkAAAABgAAAAAAAAADZmFuAAAAABMAAAABAAAD6QAAAAIAAAfQAAAABUVycm9yAAAA",
        "AAAAAAAAAAAAAAAMb3Blbl9kaXNwdXRlAAAAAgAAAAAAAAAIb3JkZXJfaWQAAAAGAAAAAAAAAANmYW4AAAAAEwAAAAEAAAPpAAAAAgAAB9AAAAAFRXJyb3IAAAA=",
        "AAAAAAAAAINBbnlvbmUuIFBheXMgZmFucyB0aGVpciBwYXJ0IG9mIHJldHVybmVkIGdyb3VwIHNoaXBwaW5nLiBGYW5zIHdobyBhcmUgbm90CnBhaWQgaGVyZSBnZXQgaXQgYXV0b21hdGljYWxseSB3aGVuIHRoZWlyIHBhcmNlbCBzZXR0bGVzLgAAAAAMcGF5X3NoaXBwaW5nAAAAAgAAAAAAAAAIb3JkZXJfaWQAAAAGAAAAAAAAAARmYW5zAAAD6gAAABMAAAABAAAD6QAAAAIAAAfQAAAABUVycm9yAAAA",
        "AAAAAAAAALBBbnlvbmUuIFJlZnVuZHMgdXAgdG8gYGxpbWl0YCBmYW5zIHdoZW4gdGhlIG1pbmltdW0gd2FzIG1pc3NlZCwgd2hlbiB0aGUKZGVwb3NpdCB3YXMgbm90IGxvY2tlZCBpbiB0aW1lLCBvciBhZnRlciBhIGNhbmNlbGxhdGlvbi4gQ2FsbCBhZ2FpbiB1bnRpbAp0aGUgb3JkZXIgc3RhdHVzIGlzIFJlZnVuZGVkLgAAAAxyZWZ1bmRfYmF0Y2gAAAACAAAAAAAAAAhvcmRlcl9pZAAAAAYAAAAAAAAABWxpbWl0AAAAAAAABAAAAAEAAAPpAAAH0AAAAAZTdGF0dXMAAAAAB9AAAAAFRXJyb3IAAAA=",
        "AAAAAAAAAAAAAAANX19jb25zdHJ1Y3RvcgAAAAAAAAYAAAAAAAAACGF0dGVzdG9yAAAAEwAAAAAAAAAIcmVzb2x2ZXIAAAATAAAAAAAAAAphcHBfd2FsbGV0AAAAAAATAAAAAAAAAAZ0b2tlbnMAAAAAA+oAAAATAAAAAAAAAAd3aW5kb3dzAAAAB9AAAAAHV2luZG93cwAAAAAAAAAAC2ZpcnN0X29yZGVyAAAAAAYAAAABAAAD6QAAAAIAAAfQAAAABUVycm9yAAAA",
        "AAAAAAAAAPJBbnlvbmUuIFdvcmtzIHRocm91Z2ggdGhlIGZhbiBsaXN0IHR3aWNlLCBgbGltaXRgIGZhbnMgcGVyIGNhbGwuIFRoZSBmaXJzdApwYXNzIHNldHRsZXMgcGFyY2VscyB0aGF0IGhhZCBsb3N0IHByb3RlY3Rpb24sIHNvIHRoZXkgZG8gbm90IGRpbHV0ZSB0aGUKb3RoZXJzLiBUaGUgc2Vjb25kIHBhc3MgcGF5cyBldmVyeSBwcm90ZWN0ZWQgZmFuIHdpdGhvdXQgdHJhY2tpbmcuClJldHVybnMgdHJ1ZSB3aGVuIGZpbmlzaGVkLgAAAAAADWRlZmF1bHRfYmF0Y2gAAAAAAAACAAAAAAAAAAhvcmRlcl9pZAAAAAYAAAAAAAAABWxpbWl0AAAAAAAABAAAAAEAAAPpAAAAAQAAB9AAAAAFRXJyb3IAAAA=",
        "AAAAAAAAAEVNb3N0IHB1cmNoYXNlIG1vbmV5IHRoZSBvcmdhbmlzZXIncyBydW5uaW5nIG9yZGVycyBtYXkgaG9sZCB0b2dldGhlci4AAAAAAAANb3JnYW5pc2VyX2NhcAAAAAAAAAEAAAAAAAAACW9yZ2FuaXNlcgAAAAAAABMAAAABAAAACw==",
        "AAAAAAAAAERUaGUgZmFuIGNvbmZpcm1zIHRoZSBwYXJjZWwgYXJyaXZlZC4gVGhpcyBhbHNvIGVuZHMgYW4gb3BlbiBkaXNwdXRlLgAAAA5jb25maXJtX3BhcmNlbAAAAAAAAgAAAAAAAAAIb3JkZXJfaWQAAAAGAAAAAAAAAANmYW4AAAAAEwAAAAEAAAPpAAAAAgAAB9AAAAAFRXJyb3IAAAA=",
        "AAAAAAAAAA5BdHRlc3RvciBvbmx5LgAAAAAADm1hcmtfZGVsaXZlcmVkAAAAAAACAAAAAAAAAAhvcmRlcl9pZAAAAAYAAAAAAAAABGZhbnMAAAPqAAAAEwAAAAEAAAPpAAAAAgAAB9AAAAAFRXJyb3IAAAA=",
        "AAAAAAAAAAAAAAAOcmVjb3JkX3JlY2VpcHQAAAAAAAIAAAAAAAAACG9yZGVyX2lkAAAABgAAAAAAAAAEaGFzaAAAA+4AAAAgAAAAAQAAA+kAAAACAAAH0AAAAAVFcnJvcgAAAA==",
        "AAAAAAAAAEBBbnlvbmUuIENvbXBsZXRlcyBhIHBhcmNlbCA3IGRheXMgYWZ0ZXIgaXQgd2FzIG1hcmtlZCBkZWxpdmVyZWQuAAAAD2NvbXBsZXRlX3BhcmNlbAAAAAACAAAAAAAAAAhvcmRlcl9pZAAAAAYAAAAAAAAAA2ZhbgAAAAATAAAAAQAAA+kAAAACAAAH0AAAAAVFcnJvcgAAAA==",
        "AAAAAAAAAIBBbnlvbmUuIGB3YWl0aW5nX2ZhbmAgaXMgYW55IGZhbiB3aG9zZSBwYXJjZWwgaXMgcHJvdGVjdGVkIGFuZCBzdGlsbCBoYXMKbm8gdHJhY2tpbmcgYWZ0ZXIgdGhlIHNoaXAtYnkgZGF0ZSBwbHVzIHRoZSBncmFjZSB0aW1lLgAAAA9kZWNsYXJlX2RlZmF1bHQAAAAAAgAAAAAAAAAIb3JkZXJfaWQAAAAGAAAAAAAAAAt3YWl0aW5nX2ZhbgAAAAATAAAAAQAAA+kAAAACAAAH0AAAAAVFcnJvcgAAAA==",
        "AAAAAAAAANZBdHRlc3RvciBvbmx5LiBSZWplY3RzIGZhbHNlIHRyYWNraW5nIG9mIHBhcmNlbHMgbm90IG1hcmtlZCBkZWxpdmVyZWQuIFRoZQpwYXJjZWwgd2FpdHMgZm9yIHRyYWNraW5nIGFnYWluIGFuZCB0aGUgZGVmYXVsdCBydWxlcyBhcHBseSB0byBpdC4gQWZ0ZXIgYQpkZWZhdWx0IHRoZSBmYW4gaXMgcmVmdW5kZWQgZnJvbSB0aGUgZGVwb3NpdCByaWdodCBhd2F5IGluc3RlYWQuAAAAAAAPcmVqZWN0X3RyYWNraW5nAAAAAAIAAAAAAAAACG9yZGVyX2lkAAAABgAAAAAAAAAEZmFucwAAA+oAAAATAAAAAQAAA+kAAAACAAAH0AAAAAVFcnJvcgAAAA==",
        "AAAAAAAAAHhSZWxlYXNlcyBwYWlkIHBvc3RhZ2UgZm9yIHVwIHRvIDEwIHBhcmNlbHMuIFRoZSBuZXh0IGJhdGNoIHVubG9ja3Mgd2hlbgpldmVyeSBwYXJjZWwgb2YgdGhlIHByZXZpb3VzIGJhdGNoIGhhcyB0cmFja2luZy4AAAAPcmVsZWFzZV9wb3N0YWdlAAAAAAIAAAAAAAAACG9yZGVyX2lkAAAABgAAAAAAAAAEZmFucwAAA+oAAAATAAAAAQAAA+kAAAALAAAH0AAAAAVFcnJvcgAAAA==",
        "AAAAAAAAAAAAAAAPcmVxdWVzdF9wb3N0YWdlAAAAAAIAAAAAAAAACG9yZGVyX2lkAAAABgAAAAAAAAAIcmVxdWVzdHMAAAPqAAAH0AAAAA5Qb3N0YWdlUmVxdWVzdAAAAAAAAQAAA+kAAAACAAAH0AAAAAVFcnJvcgAAAA==",
        "AAAAAAAAACpSZXNvbHZlciBvbmx5LCBpbnNpZGUgdGhlIGRlY2lzaW9uIHdpbmRvdy4AAAAAAA9yZXNvbHZlX2Rpc3B1dGUAAAAAAwAAAAAAAAAIb3JkZXJfaWQAAAAGAAAAAAAAAANmYW4AAAAAEwAAAAAAAAAGcmVmdW5kAAAAAAABAAAAAQAAA+kAAAACAAAH0AAAAAVFcnJvcgAAAA==",
        "AAAAAAAAAI1UaGUgb3JnYW5pc2VyIGdpdmVzIGJhY2sgdW51c2VkIGdyb3VwIHNoaXBwaW5nLiBJdCBoYXMgdG8gaGFwcGVuIGJlZm9yZQp0aGUgZmlyc3QgcGFyY2VsIGlzIHBvc3RlZCBvciBzZXR0bGVkLCBzbyBldmVyeSBmYW4gZ2V0cyBhIGZhaXIgcGFydC4AAAAAAAAPcmV0dXJuX3NoaXBwaW5nAAAAAAIAAAAAAAAACG9yZGVyX2lkAAAABgAAAAAAAAAGYW1vdW50AAAAAAALAAAAAQAAA+kAAAACAAAH0AAAAAVFcnJvcgAAAA==",
        "AAAAAAAAAAAAAAAPc3VibWl0X3RyYWNraW5nAAAAAAIAAAAAAAAACG9yZGVyX2lkAAAABgAAAAAAAAAHcGFyY2VscwAAAAPqAAAH0AAAAAhUcmFja2luZwAAAAEAAAPpAAAAAgAAB9AAAAAFRXJyb3IAAAA=",
        "AAAAAAAAAIlBbnlvbmUsIHdoZW4gdGhlIHJlc29sdmVyIG1hZGUgbm8gZGVjaXNpb24gaW4gdGltZS4gVGhlIG9yZ2FuaXNlciB3aW5zIGlmCnRoZSBwYXJjZWwgd2FzIG1hcmtlZCBkZWxpdmVyZWQsIG90aGVyd2lzZSB0aGUgZmFuIGlzIHJlZnVuZGVkLgAAAAAAAA90aW1lb3V0X2Rpc3B1dGUAAAAAAgAAAAAAAAAIb3JkZXJfaWQAAAAGAAAAAAAAAANmYW4AAAAAEwAAAAEAAAPpAAAAAgAAB9AAAAAFRXJyb3IAAAA=",
        "AAAAAAAAAAAAAAAQb3JnYW5pc2VyX3JlY29yZAAAAAEAAAAAAAAACW9yZ2FuaXNlcgAAAAAAABMAAAABAAAH0AAAAAZSZWNvcmQAAA==",
        "AAAAAAAAACZBIG5ldyBwaG90byBoYXMgdG8gYmUgY29uZmlybWVkIGFnYWluLgAAAAAAEHJlY29yZF9ib3hfcGhvdG8AAAACAAAAAAAAAAhvcmRlcl9pZAAAAAYAAAAAAAAABGhhc2gAAAPuAAAAIAAAAAEAAAPpAAAAAgAAB9AAAAAFRXJyb3IAAAA=",
        "AAAAAAAAAHNBIGZhbiBhcHByb3ZlcyB0aGUgcHJvcG9zZWQgZXh0ZW5zaW9uLiBJdCB0YWtlcyBlZmZlY3Qgb25jZSBmYW5zIGhvbGRpbmcKbW9yZSB0aGFuIGhhbGYgb2YgYWxsIHVuaXRzIGhhdmUgYXBwcm92ZWQuAAAAABFhcHByb3ZlX2V4dGVuc2lvbgAAAAAAAAIAAAAAAAAACG9yZGVyX2lkAAAABgAAAAAAAAADZmFuAAAAABMAAAABAAAD6QAAAAEAAAfQAAAABUVycm9yAAAA",
        "AAAAAAAAAAAAAAARcHJvcG9zZV9leHRlbnNpb24AAAAAAAACAAAAAAAAAAhvcmRlcl9pZAAAAAYAAAAAAAAAC25ld19zaGlwX2J5AAAAAAYAAAABAAAD6QAAAAIAAAfQAAAABUVycm9yAAAA",
        "AAAAAAAAACxEZXBvc2l0IHRoZSBvcmRlciBuZWVkcyBhdCBpdHMgY3VycmVudCBzaXplLgAAABJkZXBvc2l0X25lZWRlZF9ub3cAAAAAAAEAAAAAAAAACG9yZGVyX2lkAAAABgAAAAEAAAPpAAAACwAAB9AAAAAFRXJyb3IAAAA=",
        "AAAAAAAAAHBBbnlvbmUuIFJlZnVuZHMgYSBmYW4gZnJvbSB0aGUgZGVwb3NpdCB3aGVuIHRoZSBwYXJjZWwgd2FzIG5ldmVyIG1hcmtlZApkZWxpdmVyZWQgaW4gdGhlIDkwIGRheXMgYWZ0ZXIgdHJhY2tpbmcuAAAAEnJlZnVuZF91bmRlbGl2ZXJlZAAAAAAAAgAAAAAAAAAIb3JkZXJfaWQAAAAGAAAAAAAAAANmYW4AAAAAEwAAAAEAAAPpAAAAAgAAB9AAAAAFRXJyb3IAAAA=",
        "AAAAAAAAAIhMaXZlIGd1YXJhbnRlZWQgcmVmdW5kIGZvciBmYW5zIHN0aWxsIHdhaXRpbmcsIGluIGh1bmRyZWR0aHMgb2YgYSBwZXJjZW50Cm9mIHB1cmNoYXNlIG1vbmV5ICgxMDAwMCA9IDEwMCUpLiBaZXJvIHdoZW4gbm9ib2R5IGlzIHdhaXRpbmcuAAAAFWd1YXJhbnRlZWRfcmVmdW5kX2JwcwAAAAAAAAEAAAAAAAAACG9yZGVyX2lkAAAABgAAAAEAAAPpAAAABAAAB9AAAAAFRXJyb3IAAAA=",
        "AAAAAAAAAERQdXJjaGFzZSBtb25leSBvZiBhbGwgdGhlIG9yZ2FuaXNlcidzIG9yZGVycyBub3QgQ2xvc2VkIG9yIFJlZnVuZGVkLgAAABdvcmdhbmlzZXJfb3Blbl9wdXJjaGFzZQAAAAABAAAAAAAAAAlvcmdhbmlzZXIAAAAAAAATAAAAAQAAAAs=",
        "AAAAAQAAAAAAAAAAAAAAA0ZhbgAAAAASAAAAAAAAAAdhcHBfZmVlAAAAAAsAAAAAAAAAEmFwcHJvdmVkX2V4dGVuc2lvbgAAAAAAAQAAAAAAAAAMZGVsaXZlcmVkX2F0AAAABgAAAAAAAAALZGlzcHV0ZWRfYXQAAAAABgAAAD9GZWVzIHN0aWxsIGxvY2tlZCBmb3IgdGhpcyBmYW4uIFplcm8gb25jZSByZWxlYXNlZCBvciByZWZ1bmRlZC4AAAAADW9yZ2FuaXNlcl9mZWUAAAAAAAALAAAAAAAAAAZwYXJjZWwAAAAAB9AAAAAGUGFyY2VsAAAAAAAAAAAAB3Bvc3RhZ2UAAAAACwAAAAAAAAAMcG9zdGFnZV9wYWlkAAAAAQAAAAAAAAAQcG9zdGFnZV9yZWxlYXNlZAAAAAEAAAAgWmVybyB1bnRpbCBwb3N0YWdlIGlzIHJlcXVlc3RlZC4AAAAUcG9zdGFnZV9yZXF1ZXN0ZWRfYXQAAAAGAAAAAAAAAAhwdXJjaGFzZQAAAAsAAAAAAAAACnF1YW50aXRpZXMAAAAAA+oAAAAEAAAAG1RvdGFsIHJlZnVuZGVkIHRvIHRoaXMgZmFuLgAAAAAIcmVmdW5kZWQAAAALAAAAAAAAAAhzaGlwcGluZwAAAAsAAAAAAAAAEXNoaXBwaW5nX3JlY2VpdmVkAAAAAAAACwAAAAAAAAAKdHJhY2tlZF9hdAAAAAAABgAAAAAAAAANdHJhY2tpbmdfaGFzaAAAAAAAA+gAAAPuAAAAIAAAAAAAAAAFdW5pdHMAAAAAAAAE",
        "AAAAAQAAAAAAAAAAAAAABEl0ZW0AAAADAAAAAAAAAA5ncm91cF9zaGlwcGluZwAAAAAACwAAAAAAAAAMbWF4X3F1YW50aXR5AAAABAAAAAAAAAAFcHJpY2UAAAAAAAAL",
        "AAAABAAAAAAAAAAAAAAABUVycm9yAAAAAAAAKQAAAAAAAAAJQmFkQ29uZmlnAAAAAAAAAQAAAAAAAAAIQmFkVGVybXMAAAACAAAAAAAAAA9Ub2tlbk5vdEFsbG93ZWQAAAAAAwAAAAAAAAAKRmVlVG9vSGlnaAAAAAAABAAAAAAAAAAJTm9WYWxpZElkAAAAAAAABQAAAAAAAAAST3JnYW5pc2VyRGVmYXVsdGVkAAAAAAAGAAAAAAAAAA1PcmRlck5vdEZvdW5kAAAAAAAABwAAAAAAAAALRmFuTm90Rm91bmQAAAAACAAAAAAAAAALV3JvbmdTdGF0dXMAAAAACQAAAAAAAAANSm9pbmluZ0Nsb3NlZAAAAAAAAAoAAAAAAAAADUFscmVhZHlKb2luZWQAAAAAAAALAAAAAAAAAAtCYWRRdWFudGl0eQAAAAAMAAAAAAAAAAdPdmVyQ2FwAAAAAA0AAAAAAAAACU9yZGVyRnVsbAAAAAAAAA4AAAAAAAAACFRvb0Vhcmx5AAAADwAAAAAAAAAHVG9vTGF0ZQAAAAAQAAAAAAAAAA1NaW5pbXVtTm90TWV0AAAAAAAAEQAAAAAAAAAJQmFkQW1vdW50AAAAAAAAEgAAAAAAAAAQQmFja2Vyc092ZXJMaW1pdAAAABMAAAAAAAAADlRvb01hbnlCYWNrZXJzAAAAAAAUAAAAAAAAAAhCYWRCYXRjaAAAABUAAAAAAAAAEFBhcmNlbE5vdFdhaXRpbmcAAAAWAAAAAAAAAA9QYXJjZWxOb3RQb3N0ZWQAAAAAFwAAAAAAAAARUGFyY2VsTm90RGlzcHV0ZWQAAAAAAAAYAAAAAAAAABdQb3N0YWdlQWxyZWFkeVJlcXVlc3RlZAAAAAAZAAAAAAAAAA1Qb3N0YWdlTm90RHVlAAAAAAAAGgAAAAAAAAAOUG9zdGFnZU5vdFBhaWQAAAAAABsAAAAAAAAAElBvc3RhZ2VCYXRjaExvY2tlZAAAAAAAHAAAAAAAAAAQQWxyZWFkeURlbGl2ZXJlZAAAAB0AAAAAAAAADkFscmVhZHlQb3N0aW5nAAAAAAAeAAAAAAAAAAxOb3RQcm90ZWN0ZWQAAAAfAAAAAAAAAA1FeHRlbnNpb25Vc2VkAAAAAAAAIAAAAAAAAAALTm9FeHRlbnNpb24AAAAAIQAAAAAAAAAPQWxyZWFkeUFwcHJvdmVkAAAAACIAAAAAAAAACk5vdFNldHRsZWQAAAAAACMAAAAAAAAADE5vdGhpbmdUb1BheQAAACQAAAAAAAAAEURlZmF1bHRJblByb2dyZXNzAAAAAAAAJQAAAAAAAAANTm90RW5vdWdoSGVsZAAAAAAAACYAAAAAAAAAE09yZ2FuaXNlckNhbm5vdEpvaW4AAAAAJwAAAAAAAAAKTm9Cb3hQaG90bwAAAAAAKAAAAAAAAAAPQm94Tm90Q29uZmlybWVkAAAAACk=",
        "AAAAAQAAAAAAAAAAAAAABU9yZGVyAAAAAAAAIAAAAAAAAAAOYmFja2VyX2RlcG9zaXQAAAAAAAsAAAA1QmFja2VycycgcGFydCBvZiB0aGUgb3JnYW5pc2VyIGZlZSwgaGVsZCB1bnRpbCBjbG9zZS4AAAAAAAAOYmFja2VyX3Jld2FyZHMAAAAAAAsAAABDU2V0IGJ5IHRoZSBhdHRlc3Rvci4gSG9tZSBwb3N0YWdlIGNhbiBvbmx5IGJlIHJlcXVlc3RlZCBhZnRlcndhcmRzLgAAAAANYm94X2NvbmZpcm1lZAAAAAAAAAEAAAAAAAAADmJveF9waG90b19oYXNoAAAAAAPoAAAD7gAAACAAAAAAAAAAEWNvbXBsZXRlZF9wYXJjZWxzAAAAAAAABAAAAAAAAAASY29tcGxldGVkX3B1cmNoYXNlAAAAAAALAAAALVBvc2l0aW9uIGluIHRoZSBmYW4gbGlzdCBmb3IgYmF0Y2hlZCBwYXlvdXRzLgAAAAAAAAZjdXJzb3IAAAAAAAQAAABEVHJ1ZSB3aGlsZSBhIGRlZmF1bHQgaXMgc3RpbGwgcmVtb3ZpbmcgcGFyY2VscyB0aGF0IGxvc3QgcHJvdGVjdGlvbi4AAAAQZGVmYXVsdF9zY2FubmluZwAAAAEAAAAAAAAADGRlZmF1bHRlZF9hdAAAAAYAAAAAAAAAC2RlcG9zaXRfYnBzAAAAAAQAAAAAAAAADGRlcG9zaXRfbGVmdAAAAAsAAAAAAAAAEGRlcG9zaXRfcmVxdWlyZWQAAAALAAAAAAAAAAlleHRlbnNpb24AAAAAAAfQAAAACUV4dGVuc2lvbgAAAAAAAAAAAAAIbW9uZXlfaW4AAAALAAAAAAAAAAltb25leV9vdXQAAAAAAAALAAAAAAAAAAlvcmdhbmlzZXIAAAAAAAATAAAAAAAAABFvcmdhbmlzZXJfZGVwb3NpdAAAAAAAAAsAAAAyUGFyY2VscyB3aXRoIHJlbGVhc2VkIHBvc3RhZ2UgYW5kIG5vIHRyYWNraW5nIHlldC4AAAAAABNwb3N0YWdlX291dHN0YW5kaW5nAAAAAAQAAAAAAAAAEHBvc3RhZ2VfcmVsZWFzZWQAAAALAAAAAAAAAAhwdXJjaGFzZQAAAAsAAAAAAAAADHJlY2VpcHRfaGFzaAAAA+gAAAPuAAAAIAAAAAAAAAANcmVmdW5kX3JlYXNvbgAAAAAAB9AAAAAMUmVmdW5kUmVhc29uAAAAAAAAAAdzZXR0bGVkAAAAAAQAAAAAAAAACHNoaXBwaW5nAAAACwAAAAAAAAARc2hpcHBpbmdfcmV0dXJuZWQAAAAAAAALAAAAFFVuaXRzIHNvbGQgcGVyIGl0ZW0uAAAABHNvbGQAAAPqAAAABAAAAAAAAAAGc3RhdHVzAAAAAAfQAAAABlN0YXR1cwAAAAAAAAAAAAV0ZXJtcwAAAAAAB9AAAAAFVGVybXMAAAAAAABNUGFyY2VscyB3aXRoIHRyYWNraW5nLCBzZXR0bGVkIG9uZXMgaW5jbHVkZWQuIFJlamVjdGVkIHRyYWNraW5nIGlzIHRha2VuIG91dC4AAAAAAAAHdHJhY2tlZAAAAAAEAAAAAAAAAAV1bml0cwAAAAAAAAQAAAAAAAAACXVuc2V0dGxlZAAAAAAAAAQAAAA5UHVyY2hhc2UgbW9uZXkgb2YgZmFucyB3aG9zZSBwYXJjZWxzIGFyZSBub3Qgc2V0dGxlZCB5ZXQuAAAAAAAAEHdhaXRpbmdfcHVyY2hhc2UAAAAL",
        "AAAAAQAAAAAAAAAAAAAABVF1b3RlAAAAAAAABgAAAAAAAAAHYXBwX2ZlZQAAAAALAAAAAAAAAA1vcmdhbmlzZXJfZmVlAAAAAAAACwAAAAAAAAAIcHVyY2hhc2UAAAALAAAAAAAAAAhzaGlwcGluZwAAAAsAAAAAAAAABXRvdGFsAAAAAAAACwAAAAAAAAAFdW5pdHMAAAAAAAAE",
        "AAAAAQAAAINXaGF0IHRoZSBvcmdhbmlzZXIgc2V0cyB3aGVuIG9wZW5pbmcgYW4gb3JkZXIuIE5ldmVyIGNoYW5nZXMgYWZ0ZXJ3YXJkcywKYXBhcnQgZnJvbSB0aGUgc2hpcC1ieSBkYXRlIHRocm91Z2ggYW4gYXBwcm92ZWQgZXh0ZW5zaW9uLgAAAAAAAAAABVRlcm1zAAAAAAAACAAAAAAAAAAMZmVlX3Blcl91bml0AAAACwAAAAAAAAAFaXRlbXMAAAAAAAPqAAAH0AAAAARJdGVtAAAAAAAAAA1qb2luX2RlYWRsaW5lAAAAAAAABgAAAD1UaW1lIHRvIGxvY2sgdGhlIGRlcG9zaXQgYWZ0ZXIgdGhlIGpvaW4gZGVhZGxpbmUsIGluIHNlY29uZHMuAAAAAAAADGxvY2tfZGVwb3NpdAAAAAYAAAAAAAAAC21heF9wb3N0YWdlAAAAAAsAAAAAAAAACW1pbl91bml0cwAAAAAAAAQAAAAAAAAAB3NoaXBfYnkAAAAABgAAAAAAAAAFdG9rZW4AAAAAAAAT",
        "AAAAAQAAAAAAAAAAAAAABkJhY2tlcgAAAAAAAwAAAAAAAAAHYWRkcmVzcwAAAAATAAAAAAAAAAZhbW91bnQAAAAAAAsAAABEV2hhdCBjYW1lIGJhY2sgd2hlbiB0aGUgb3JkZXIgZW5kZWQsIHdpdGggZWFybmluZ3MuIFplcm8gdW50aWwgdGhlbi4AAAAEcGFpZAAAAAs=",
        "AAAAAQAAAAAAAAAAAAAABkNvbmZpZwAAAAAABgAAACpSZWNlaXZlcyB0aGUgYXBwIGZlZSBvZiBjb21wbGV0ZWQgcGFyY2Vscy4AAAAAAAphcHBfd2FsbGV0AAAAAAATAAAAKE1hcmtzIG9yZ2FuaXNlciBJRCBmbGFncyBhbmQgZGVsaXZlcmllcy4AAAAIYXR0ZXN0b3IAAAATAAAARlRydWUgd2hlbiB0aGUgd2luZG93cyBkaWZmZXIgZnJvbSB0aGUgc3RhbmRhcmQgb25lcyAoZGVtbyBkZXBsb3ltZW50KS4AAAAAAAxkZW1vX3dpbmRvd3MAAAABAAAAEURlY2lkZXMgZGlzcHV0ZXMuAAAAAAAACHJlc29sdmVyAAAAEwAAAC1Ub2tlbnMgYW4gb3JkZXIgbWF5IHVzZS4gQWxsIGhhdmUgNyBkZWNpbWFscy4AAAAAAAAGdG9rZW5zAAAAAAPqAAAAEwAAAAAAAAAHd2luZG93cwAAAAfQAAAAB1dpbmRvd3MA",
        "AAAAAwAAAAAAAAAAAAAABlBhcmNlbAAAAAAABgAAAAAAAAAHV2FpdGluZwAAAAAAAAAAAAAAAAZQb3N0ZWQAAAAAAAEAAAAAAAAACERpc3B1dGVkAAAAAgAAAAAAAAAJQ29tcGxldGVkAAAAAAAAAwAAAAAAAAAIUmVmdW5kZWQAAAAEAAAAQUhvbWUgcG9zdGFnZSB3YXMgbm90IHBhaWQgaW4gdGltZSwgc28gdGhlIHBhcmNlbCBsb3N0IHByb3RlY3Rpb24uAAAAAAAABkxhcHNlZAAAAAAABQ==",
        "AAAAAQAAAAAAAAAAAAAABlJlY29yZAAAAAAAAwAAAAAAAAAQY29tcGxldGVkX29yZGVycwAAAAQAAAAAAAAACWRlZmF1bHRlZAAAAAAAAAEAAAAAAAAAEWxhcmdlc3RfY29tcGxldGVkAAAAAAAACw==",
        "AAAAAwAAAAAAAAAAAAAABlN0YXR1cwAAAAAABgAAADdGYW5zIGNhbiBqb2luLCBvciB0aGUgb3JnYW5pc2VyIGlzIGxvY2tpbmcgdGhlIGRlcG9zaXQuAAAAAARPcGVuAAAAAAAAAChEZXBvc2l0IGxvY2tlZCwgcHVyY2hhc2UgbW9uZXkgcmVsZWFzZWQuAAAABkFjdGl2ZQAAAAAAAQAAACdGdWxsIHJlZnVuZHMgYXJlIGJlaW5nIHBhaWQgaW4gYmF0Y2hlcy4AAAAACVJlZnVuZGluZwAAAAAAAAIAAAAAAAAACFJlZnVuZGVkAAAAAwAAADpPcmdhbmlzZXIgZGVmYXVsdGVkLiBGYW5zIGFyZSBiZWluZyBwYWlkIGZyb20gdGhlIGRlcG9zaXQuAAAAAAAJRGVmYXVsdGVkAAAAAAAABAAAAAAAAAAGQ2xvc2VkAAAAAAAF",
        "AAAAAQAAAEZUaW1lIHdpbmRvd3MgaW4gc2Vjb25kcy4gVGhleSBhcmUgZml4ZWQgd2hlbiB0aGUgY29udHJhY3QgaXMgZGVwbG95ZWQuAAAAAAAAAAAAB1dpbmRvd3MAAAAACAAAAD1UaW1lIGFmdGVyIHRoZSBzaGlwLWJ5IGRhdGUgYmVmb3JlIGEgZGVmYXVsdCBjYW4gYmUgZGVjbGFyZWQuAAAAAAAADWRlZmF1bHRfZ3JhY2UAAAAAAAAGAAAAQFRpbWUgYWZ0ZXIgIm1hcmtlZCBkZWxpdmVyZWQiIHdoZW4gYSBwYXJjZWwgY29tcGxldGVzIGJ5IGl0c2VsZi4AAAASZGVsaXZlcmVkX2NvbXBsZXRlAAAAAAAGAAAAP1RpbWUgYWZ0ZXIgdHJhY2tpbmcgd2hlbiBhbiB1bmRlbGl2ZXJlZCBwYXJjZWwgY2FuIGJlIGRpc3B1dGVkLgAAAAAMZGlzcHV0ZV9mcm9tAAAABgAAAFBTaG9ydGVzdCB0aW1lIGFuIG9yZGVyIGNhbiBnaXZlIGZvciBsb2NraW5nIHRoZSBkZXBvc2l0IGFmdGVyIHRoZSBqb2luIGRlYWRsaW5lLgAAAAxsb2NrX2RlcG9zaXQAAAAGAAAAJkxvbmdlc3QgZXh0ZW5zaW9uIG9mIHRoZSBzaGlwLWJ5IGRhdGUuAAAAAAANbWF4X2V4dGVuc2lvbgAAAAAAAAYAAAA5VGltZSBhIGZhbiBoYXMgdG8gcGF5IGhvbWUgcG9zdGFnZSBhZnRlciBpdCBpcyByZXF1ZXN0ZWQuAAAAAAAAC3BheV9wb3N0YWdlAAAAAAYAAAAqVGltZSB0aGUgcmVzb2x2ZXIgaGFzIHRvIGRlY2lkZSBhIGRpc3B1dGUuAAAAAAAHcmVzb2x2ZQAAAAAGAAAARVRpbWUgYWZ0ZXIgdHJhY2tpbmcgd2hlbiBhIHBhcmNlbCBuZXZlciBtYXJrZWQgZGVsaXZlcmVkIGlzIHJlZnVuZGVkLgAAAAAAABJ1bmRlbGl2ZXJlZF9yZWZ1bmQAAAAAAAY=",
        "AAAAAQAAAAAAAAAAAAAACFRyYWNraW5nAAAAAgAAAAAAAAADZmFuAAAAABMAAAAAAAAABGhhc2gAAAPuAAAAIA==",
        "AAAAAQAAAAAAAAAAAAAACUV4dGVuc2lvbgAAAAAAAAMAAAAAAAAADmFwcHJvdmVkX3VuaXRzAAAAAAAEAAAAAAAAAAdncmFudGVkAAAAAAEAAAA8WmVybyB1bnRpbCB0aGUgb3JnYW5pc2VyIHByb3Bvc2VzIHRoZSBvbmUgYWxsb3dlZCBleHRlbnNpb24uAAAAC25ld19zaGlwX2J5AAAAAAY=",
        "AAAAAwAAAAAAAAAAAAAADFJlZnVuZFJlYXNvbgAAAAQAAAAAAAAABE5vbmUAAAAAAAAAAAAAAA1NaW5pbXVtTWlzc2VkAAAAAAAAAQAAAAAAAAANRGVwb3NpdE1pc3NlZAAAAAAAAAIAAAAAAAAACUNhbmNlbGxlZAAAAAAAAAM=",
        "AAAAAQAAAAAAAAAAAAAADlBvc3RhZ2VSZXF1ZXN0AAAAAAACAAAAAAAAAAZhbW91bnQAAAAAAAsAAAAAAAAAA2ZhbgAAAAAT",
        "AAAABQAAAAAAAAAAAAAABExlZnQAAAABAAAABGxlZnQAAAADAAAAAAAAAAVvcmRlcgAAAAAAAAYAAAABAAAAAAAAAANmYW4AAAAAEwAAAAEAAAAAAAAACHJlZnVuZGVkAAAACwAAAAAAAAAC",
        "AAAABQAAAAAAAAAAAAAABkpvaW5lZAAAAAAAAQAAAAZqb2luZWQAAAAAAAQAAAAAAAAABW9yZGVyAAAAAAAABgAAAAEAAAAAAAAAA2ZhbgAAAAATAAAAAQAAAAAAAAAFdW5pdHMAAAAAAAAEAAAAAAAAAAAAAAAEcGFpZAAAAAsAAAAAAAAAAg==",
        "AAAABQAAAAAAAAAAAAAACUlkRmxhZ1NldAAAAAAAAAEAAAALaWRfZmxhZ19zZXQAAAAAAgAAAAAAAAAJb3JnYW5pc2VyAAAAAAAAEwAAAAEAAAAAAAAAC3ZhbGlkX3VudGlsAAAAAAYAAAAAAAAAAg==",
        "AAAABQAAAAAAAAAAAAAAC0ZhblJlZnVuZGVkAAAAAAEAAAAMZmFuX3JlZnVuZGVkAAAAAwAAAAAAAAAFb3JkZXIAAAAAAAAGAAAAAQAAAAAAAAADZmFuAAAAABMAAAABAAAAAAAAAAZhbW91bnQAAAAAAAsAAAAAAAAAAg==",
        "AAAABQAAAAAAAAAAAAAAC09yZGVyQ2xvc2VkAAAAAAEAAAAMb3JkZXJfY2xvc2VkAAAABAAAAAAAAAAFb3JkZXIAAAAAAAAGAAAAAQAAAAAAAAAKdG9fYmFja2VycwAAAAAACwAAAAAAAAAAAAAADHRvX29yZ2FuaXNlcgAAAAsAAAAAAAAAAAAAAAdjb3VudGVkAAAAAAEAAAAAAAAAAg==",
        "AAAABQAAAAAAAAAAAAAAC09yZGVyT3BlbmVkAAAAAAEAAAAMb3JkZXJfb3BlbmVkAAAABAAAAAAAAAAFb3JkZXIAAAAAAAAGAAAAAQAAAAAAAAAJb3JnYW5pc2VyAAAAAAAAEwAAAAEAAAAAAAAAA2NhcAAAAAALAAAAAAAAAAAAAAALZGVwb3NpdF9icHMAAAAABAAAAAAAAAAC",
        "AAAABQAAAAAAAAAAAAAAC1Bvc3RhZ2VQYWlkAAAAAAEAAAAMcG9zdGFnZV9wYWlkAAAAAwAAAAAAAAAFb3JkZXIAAAAAAAAGAAAAAQAAAAAAAAADZmFuAAAAABMAAAABAAAAAAAAAAZhbW91bnQAAAAAAAsAAAAAAAAAAg==",
        "AAAABQAAAAAAAAAAAAAADEJveENvbmZpcm1lZAAAAAEAAAANYm94X2NvbmZpcm1lZAAAAAAAAAIAAAAAAAAABW9yZGVyAAAAAAAABgAAAAEAAAAAAAAABGhhc2gAAAPuAAAAIAAAAAAAAAAC",
        "AAAABQAAAAAAAAAAAAAADENyZWRpdFN0b3JlZAAAAAEAAAANY3JlZGl0X3N0b3JlZAAAAAAAAAMAAAAAAAAABXRva2VuAAAAAAAAEwAAAAEAAAAAAAAAAnRvAAAAAAATAAAAAQAAAAAAAAAGYW1vdW50AAAAAAALAAAAAAAAAAI=",
        "AAAABQAAAAAAAAAAAAAADFBhcmNlbExhcHNlZAAAAAEAAAANcGFyY2VsX2xhcHNlZAAAAAAAAAMAAAAAAAAABW9yZGVyAAAAAAAABgAAAAEAAAAAAAAAA2ZhbgAAAAATAAAAAQAAAAAAAAANZmVlc19yZWZ1bmRlZAAAAAAAAAsAAAAAAAAAAg==",
        "AAAABQAAAAAAAAAAAAAADFNoaXBwaW5nUGFpZAAAAAEAAAANc2hpcHBpbmdfcGFpZAAAAAAAAAMAAAAAAAAABW9yZGVyAAAAAAAABgAAAAEAAAAAAAAAA2ZhbgAAAAATAAAAAQAAAAAAAAAGYW1vdW50AAAAAAALAAAAAAAAAAI=",
        "AAAABQAAAAAAAAAAAAAADUNyZWRpdENsYWltZWQAAAAAAAABAAAADmNyZWRpdF9jbGFpbWVkAAAAAAADAAAAAAAAAAV0b2tlbgAAAAAAABMAAAABAAAAAAAAAAJ0bwAAAAAAEwAAAAEAAAAAAAAABmFtb3VudAAAAAAACwAAAAAAAAAC",
        "AAAABQAAAAAAAAAAAAAADURlcG9zaXRGdW5kZWQAAAAAAAABAAAADmRlcG9zaXRfZnVuZGVkAAAAAAADAAAAAAAAAAVvcmRlcgAAAAAAAAYAAAABAAAAAAAAAARmcm9tAAAAEwAAAAEAAAAAAAAABmFtb3VudAAAAAAACwAAAAAAAAAC",
        "AAAABQAAAAAAAAAAAAAADURpc3B1dGVPcGVuZWQAAAAAAAABAAAADmRpc3B1dGVfb3BlbmVkAAAAAAACAAAAAAAAAAVvcmRlcgAAAAAAAAYAAAABAAAAAAAAAANmYW4AAAAAEwAAAAEAAAAC",
        "AAAABQAAAAAAAAAAAAAADVRyYWNraW5nQWRkZWQAAAAAAAABAAAADnRyYWNraW5nX2FkZGVkAAAAAAADAAAAAAAAAAVvcmRlcgAAAAAAAAYAAAABAAAAAAAAAANmYW4AAAAAEwAAAAEAAAAAAAAABGhhc2gAAAPuAAAAIAAAAAAAAAAC",
        "AAAABQAAAAAAAAAAAAAADkRpc3B1dGVTZXR0bGVkAAAAAAABAAAAD2Rpc3B1dGVfc2V0dGxlZAAAAAAEAAAAAAAAAAVvcmRlcgAAAAAAAAYAAAABAAAAAAAAAANmYW4AAAAAEwAAAAEAAAAAAAAACHJlZnVuZGVkAAAAAQAAAAAAAAAAAAAACmJ5X3RpbWVvdXQAAAAAAAEAAAAAAAAAAg==",
        "AAAABQAAAAAAAAAAAAAADk9yZGVyQ2FuY2VsbGVkAAAAAAABAAAAD29yZGVyX2NhbmNlbGxlZAAAAAACAAAAAAAAAAVvcmRlcgAAAAAAAAYAAAABAAAAAAAAAAhyZXR1cm5lZAAAAAsAAAAAAAAAAg==",
        "AAAABQAAAAAAAAAAAAAADlJlZnVuZHNTdGFydGVkAAAAAAABAAAAD3JlZnVuZHNfc3RhcnRlZAAAAAACAAAAAAAAAAVvcmRlcgAAAAAAAAYAAAABAAAAAAAAAAZyZWFzb24AAAAAB9AAAAAMUmVmdW5kUmVhc29uAAAAAAAAAAI=",
        "AAAABQAAAAAAAAAAAAAAD0RlZmF1bHREZWNsYXJlZAAAAAABAAAAEGRlZmF1bHRfZGVjbGFyZWQAAAACAAAAAAAAAAVvcmRlcgAAAAAAAAYAAAABAAAAAAAAAAlvcmdhbmlzZXIAAAAAAAATAAAAAQAAAAI=",
        "AAAABQAAAAAAAAAAAAAAD01hcmtlZERlbGl2ZXJlZAAAAAABAAAAEG1hcmtlZF9kZWxpdmVyZWQAAAACAAAAAAAAAAVvcmRlcgAAAAAAAAYAAAABAAAAAAAAAANmYW4AAAAAEwAAAAEAAAAC",
        "AAAABQAAAAAAAAAAAAAAD1BhcmNlbENvbXBsZXRlZAAAAAABAAAAEHBhcmNlbF9jb21wbGV0ZWQAAAAEAAAAAAAAAAVvcmRlcgAAAAAAAAYAAAABAAAAAAAAAANmYW4AAAAAEwAAAAEAAAAAAAAADW9yZ2FuaXNlcl9mZWUAAAAAAAALAAAAAAAAAAAAAAAHYXBwX2ZlZQAAAAALAAAAAAAAAAI=",
        "AAAABQAAAAAAAAAAAAAAD1Bvc3RhZ2VSZWxlYXNlZAAAAAABAAAAEHBvc3RhZ2VfcmVsZWFzZWQAAAADAAAAAAAAAAVvcmRlcgAAAAAAAAYAAAABAAAAAAAAAAdwYXJjZWxzAAAAAAQAAAAAAAAAAAAAAAZhbW91bnQAAAAAAAsAAAAAAAAAAg==",
        "AAAABQAAAAAAAAAAAAAAD1JlY2VpcHRSZWNvcmRlZAAAAAABAAAAEHJlY2VpcHRfcmVjb3JkZWQAAAACAAAAAAAAAAVvcmRlcgAAAAAAAAYAAAABAAAAAAAAAARoYXNoAAAD7gAAACAAAAAAAAAAAg==",
        "AAAABQAAAAAAAAAAAAAAD1JlZnVuZHNGaW5pc2hlZAAAAAABAAAAEHJlZnVuZHNfZmluaXNoZWQAAAABAAAAAAAAAAVvcmRlcgAAAAAAAAYAAAABAAAAAg==",
        "AAAABQAAAAAAAAAAAAAAEEJveFBob3RvUmVjb3JkZWQAAAABAAAAEmJveF9waG90b19yZWNvcmRlZAAAAAAAAgAAAAAAAAAFb3JkZXIAAAAAAAAGAAAAAQAAAAAAAAAEaGFzaAAAA+4AAAAgAAAAAAAAAAI=",
        "AAAABQAAAAAAAAAAAAAAEEV4dGVuc2lvbkdyYW50ZWQAAAABAAAAEWV4dGVuc2lvbl9ncmFudGVkAAAAAAAAAgAAAAAAAAAFb3JkZXIAAAAAAAAGAAAAAQAAAAAAAAALbmV3X3NoaXBfYnkAAAAABgAAAAAAAAAC",
        "AAAABQAAAAAAAAAAAAAAEFBvc3RhZ2VSZXF1ZXN0ZWQAAAABAAAAEXBvc3RhZ2VfcmVxdWVzdGVkAAAAAAAAAwAAAAAAAAAFb3JkZXIAAAAAAAAGAAAAAQAAAAAAAAADZmFuAAAAABMAAAABAAAAAAAAAAZhbW91bnQAAAAAAAsAAAAAAAAAAg==",
        "AAAABQAAAAAAAAAAAAAAEFB1cmNoYXNlUmVsZWFzZWQAAAABAAAAEXB1cmNoYXNlX3JlbGVhc2VkAAAAAAAAAwAAAAAAAAAFb3JkZXIAAAAAAAAGAAAAAQAAAAAAAAAHZGVwb3NpdAAAAAALAAAAAAAAAAAAAAAIcHVyY2hhc2UAAAALAAAAAAAAAAI=",
        "AAAABQAAAAAAAAAAAAAAEFNoaXBwaW5nUmV0dXJuZWQAAAABAAAAEXNoaXBwaW5nX3JldHVybmVkAAAAAAAAAgAAAAAAAAAFb3JkZXIAAAAAAAAGAAAAAQAAAAAAAAAGYW1vdW50AAAAAAALAAAAAAAAAAI=",
        "AAAABQAAAAAAAAAAAAAAEFRyYWNraW5nUmVqZWN0ZWQAAAABAAAAEXRyYWNraW5nX3JlamVjdGVkAAAAAAAAAgAAAAAAAAAFb3JkZXIAAAAAAAAGAAAAAQAAAAAAAAADZmFuAAAAABMAAAABAAAAAg==",
        "AAAABQAAAAAAAAAAAAAAEUV4dGVuc2lvbkFwcHJvdmVkAAAAAAAAAQAAABJleHRlbnNpb25fYXBwcm92ZWQAAAAAAAMAAAAAAAAABW9yZGVyAAAAAAAABgAAAAEAAAAAAAAAA2ZhbgAAAAATAAAAAQAAAAAAAAAFdW5pdHMAAAAAAAAEAAAAAAAAAAI=",
        "AAAABQAAAAAAAAAAAAAAEUV4dGVuc2lvblByb3Bvc2VkAAAAAAAAAQAAABJleHRlbnNpb25fcHJvcG9zZWQAAAAAAAIAAAAAAAAABW9yZGVyAAAAAAAABgAAAAEAAAAAAAAAC25ld19zaGlwX2J5AAAAAAYAAAAAAAAAAg==" ]),
      options
    )
  }
  public readonly fromJSON = {
    join: this.txFromJSON<Result<void>>,
        leave: this.txFromJSON<Result<void>>,
        quote: this.txFromJSON<Result<Quote>>,
        get_fan: this.txFromJSON<Result<Fan>>,
        id_flag: this.txFromJSON<u64>,
        get_fans: this.txFromJSON<Array<string>>,
        credit_of: this.txFromJSON<i128>,
        get_order: this.txFromJSON<Result<Order>>,
        get_config: this.txFromJSON<Config>,
        last_order: this.txFromJSON<u64>,
        open_order: this.txFromJSON<Result<u64>>,
        close_order: this.txFromJSON<Result<void>>,
        confirm_box: this.txFromJSON<Result<void>>,
        get_backers: this.txFromJSON<Array<Backer>>,
        pay_postage: this.txFromJSON<Result<void>>,
        set_id_flag: this.txFromJSON<null>,
        cancel_order: this.txFromJSON<Result<i128>>,
        claim_credit: this.txFromJSON<Result<i128>>,
        fund_deposit: this.txFromJSON<Result<Status>>,
        lapse_parcel: this.txFromJSON<Result<void>>,
        open_dispute: this.txFromJSON<Result<void>>,
        pay_shipping: this.txFromJSON<Result<void>>,
        refund_batch: this.txFromJSON<Result<Status>>,
        default_batch: this.txFromJSON<Result<boolean>>,
        organiser_cap: this.txFromJSON<i128>,
        confirm_parcel: this.txFromJSON<Result<void>>,
        mark_delivered: this.txFromJSON<Result<void>>,
        record_receipt: this.txFromJSON<Result<void>>,
        complete_parcel: this.txFromJSON<Result<void>>,
        declare_default: this.txFromJSON<Result<void>>,
        reject_tracking: this.txFromJSON<Result<void>>,
        release_postage: this.txFromJSON<Result<i128>>,
        request_postage: this.txFromJSON<Result<void>>,
        resolve_dispute: this.txFromJSON<Result<void>>,
        return_shipping: this.txFromJSON<Result<void>>,
        submit_tracking: this.txFromJSON<Result<void>>,
        timeout_dispute: this.txFromJSON<Result<void>>,
        organiser_record: this.txFromJSON<Record>,
        record_box_photo: this.txFromJSON<Result<void>>,
        approve_extension: this.txFromJSON<Result<boolean>>,
        propose_extension: this.txFromJSON<Result<void>>,
        deposit_needed_now: this.txFromJSON<Result<i128>>,
        refund_undelivered: this.txFromJSON<Result<void>>,
        guaranteed_refund_bps: this.txFromJSON<Result<u32>>,
        organiser_open_purchase: this.txFromJSON<i128>
  }
}