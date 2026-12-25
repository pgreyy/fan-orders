/**
 * Client for the control-account contract, which holds the attestor and
 * resolver roles. Its two keys sign with ML-DSA-65 (FIPS 204). The account that
 * pays the network fee still signs the transaction itself with Ed25519.
 */
import { Contract, Keypair, xdr } from "@stellar/stellar-sdk";
import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";
import { Client as ControlBindings } from "./control-bindings.ts";
import type { ControlSigner, Network, Sent } from "./index.ts";

/** Must match CONTEXT in the contract byte for byte. */
const CONTEXT = new TextEncoder().encode("fan-orders-control/v1");

/** An ML-DSA-65 key pair. Random by default, or rebuilt from a 32 byte seed. */
export class ControlKey {
  readonly publicKey: Uint8Array;
  readonly #secretKey: Uint8Array;

  constructor(seed?: Uint8Array) {
    const { publicKey, secretKey } = ml_dsa65.keygen(seed);
    this.publicKey = publicKey;
    this.#secretKey = secretKey;
  }

  /** Signs for one control-account. Pass the result to `FanOrdersClient.send`. */
  for(account: string): ControlSigner {
    return { account, sign: (payload) => ml_dsa65.sign(payload, this.#secretKey, { context: CONTEXT }) };
  }
}

const bindingsFor = (contractId: string) =>
  new ControlBindings({ contractId, networkPassphrase: "unused", rpcUrl: "https://localhost" });

/** Encodes the constructor arguments of the control-account contract. */
export function controlConstructorArgs(active: ControlKey, recovery: ControlKey, functions: string[]): xdr.ScVal[] {
  return bindingsFor("CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD2KM").spec.funcArgsToScVals("__constructor", {
    active_key: Buffer.from(active.publicKey),
    recovery_key: Buffer.from(recovery.publicKey),
    functions,
  });
}

export class ControlAccountClient {
  private readonly bindings: ControlBindings;

  constructor(readonly network: Network, readonly contractId: string) {
    this.bindings = bindingsFor(contractId);
  }

  /** Only the recovery key can sign this. */
  replaceActiveKey(feePayer: Keypair, recovery: ControlKey, newKey: Uint8Array) {
    return this.replace(feePayer, recovery, "replace_active_key", newKey);
  }

  /** Only the current recovery key can sign this. */
  replaceRecoveryKey(feePayer: Keypair, recovery: ControlKey, newKey: Uint8Array) {
    return this.replace(feePayer, recovery, "replace_recovery_key", newKey);
  }

  activeKey = async () => Buffer.from((await this.read("active_key")) as Uint8Array);
  recoveryKey = async () => Buffer.from((await this.read("recovery_key")) as Uint8Array);
  allowedFunctions = () => this.read("allowed_functions") as Promise<string[]>;

  private replace(
    feePayer: Keypair, recovery: ControlKey, name: string, newKey: Uint8Array,
  ): Promise<Sent<xdr.ScVal | undefined>> {
    const operation = this.operation(name, { new_key: Buffer.from(newKey) });
    return this.network.submit(feePayer, [operation], name, recovery.for(this.contractId));
  }

  private async read(name: string): Promise<unknown> {
    return this.bindings.spec.funcResToNative(name, (await this.network.simulate(this.operation(name, {}), name))!);
  }

  private operation(name: string, args: object): xdr.Operation {
    return new Contract(this.contractId).call(name, ...this.bindings.spec.funcArgsToScVals(name, args));
  }
}
