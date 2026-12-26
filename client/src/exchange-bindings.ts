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




export const Errors = {
  1: {message:"TokenNotListed"},
  2: {message:"BadRate"},
  3: {message:"BadAmount"},
  /**
   * The price is above `max_in`, or the result is below `min_out`.
   */
  4: {message:"RateMoved"}
}



export interface Client {
  /**
   * Construct and simulate a quote_in transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * What `usd_amount` dollars cost in `token_in`, rounded up.
   */
  quote_in: ({token_in, usd_amount}: {token_in: string, usd_amount: i128}, options?: MethodOptions) => Promise<AssembledTransaction<Result<i128>>>

  /**
   * Construct and simulate a set_rate transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Admin only.
   */
  set_rate: ({token, rate}: {token: string, rate: i128}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a join_with transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Joins an order for `fan`, paid in `token_in`.
   */
  join_with: ({fan, token_in, max_in, order_id, quantities}: {fan: string, token_in: string, max_in: i128, order_id: u64, quantities: Array<u32>}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a leave_with transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Leaves an order and turns the dollars that come back into `token_out`.
   * Returns the amount paid out. When the change fails, nobody leaves.
   */
  leave_with: ({fan, token_out, min_out, order_id}: {fan: string, token_out: string, min_out: i128, order_id: u64}, options?: MethodOptions) => Promise<AssembledTransaction<Result<i128>>>

  /**
   * Construct and simulate a change_back transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Turns dollars back into another currency. Returns the amount paid out.
   */
  change_back: ({from, token_out, usd_amount, min_out}: {from: string, token_out: string, usd_amount: i128, min_out: i128}, options?: MethodOptions) => Promise<AssembledTransaction<Result<i128>>>

  /**
   * Construct and simulate a deposit_with transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Puts `amount` dollars into an order's deposit for `from`.
   */
  deposit_with: ({from, token_in, max_in, order_id, amount}: {from: string, token_in: string, max_in: i128, order_id: u64, amount: i128}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a postage_with transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Pays the home postage the organiser asked `fan` for.
   */
  postage_with: ({fan, token_in, max_in, order_id}: {fan: string, token_in: string, max_in: i128, order_id: u64}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

}
export class Client extends ContractClient {
  static async deploy<T = Client>(
        /** Constructor/Initialization Args for the contract's `__constructor` method */
        {admin, orders, usd, rates}: {admin: string, orders: string, usd: string, rates: Array<readonly [string, i128]>},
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
    return ContractClient.deploy({admin, orders, usd, rates}, options)
  }
  constructor(public readonly options: ContractClientOptions) {
    super(
      new ContractSpec([ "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" ]),
      options
    )
  }
  public readonly fromJSON = {
    quote_in: this.txFromJSON<Result<i128>>,
        set_rate: this.txFromJSON<Result<void>>,
        join_with: this.txFromJSON<Result<void>>,
        leave_with: this.txFromJSON<Result<i128>>,
        change_back: this.txFromJSON<Result<i128>>,
        deposit_with: this.txFromJSON<Result<void>>,
        postage_with: this.txFromJSON<Result<void>>
  }
}