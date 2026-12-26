/**
 * Client for the exchange contract, which lets a person pay a fan order in
 * their own test currency in one transaction.
 */
import { Contract, Keypair, xdr } from "@stellar/stellar-sdk";
import { Client as ExchangeBindings, Errors as ExchangeErrors } from "./exchange-bindings.ts";
import type { Network, Sent } from "./index.ts";

export { ExchangeErrors };

const NO_CONTRACT = "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD2KM";
/** Rates are units of a currency per dollar, times 10^7. */
export const RATE_SCALE = 10_000_000n;

type Name = "quote_in" | "set_rate" | "join_with" | "postage_with" | "deposit_with" | "change_back" | "leave_with";
export type ExchangeArgs<K extends Name> = Parameters<ExchangeBindings[K]>[0];

const bindingsFor = (contractId: string) =>
  new ExchangeBindings({ contractId, networkPassphrase: "unused", rpcUrl: "https://localhost" });

/** Encodes the constructor arguments of the exchange contract. */
export function exchangeConstructorArgs(args: Parameters<typeof ExchangeBindings.deploy>[0]): xdr.ScVal[] {
  return bindingsFor(NO_CONTRACT).spec.funcArgsToScVals("__constructor", args);
}

export class ExchangeClient {
  private readonly bindings: ExchangeBindings;

  constructor(readonly network: Network, readonly contractId: string) {
    this.bindings = bindingsFor(contractId);
  }

  /** What `usd_amount` dollars cost in `token_in`, rounded up. */
  async quoteIn(token_in: string, usd_amount: bigint): Promise<bigint> {
    const value = await this.network.simulate(this.operation("quote_in", { token_in, usd_amount }), "quote_in");
    return this.bindings.spec.funcResToNative("quote_in", value!).unwrap();
  }

  /** Calls a function that changes something. Resolves once it is confirmed. */
  send<K extends Name>(signer: Keypair, name: K, args: ExchangeArgs<K>): Promise<Sent<xdr.ScVal | undefined>> {
    return this.network.submit(signer, [this.operation(name, args)], name);
  }

  operation<K extends Name>(name: K, args: ExchangeArgs<K>): xdr.Operation {
    return new Contract(this.contractId).call(name, ...this.bindings.spec.funcArgsToScVals(name, args));
  }
}
