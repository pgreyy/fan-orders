/**
 * Client for the fan-orders contract.
 *
 * Every contract function is typed. Use `send` for functions that change
 * something and `read` for the others:
 *
 *   await orders.send(fanKey, "join", { order_id: 1n, fan, quantities: [1] });
 *   const order = await orders.read("get_order", { order_id: 1n });
 */
import {
  Account, Contract, Keypair, Operation, SorobanDataBuilder, Transaction,
  TransactionBuilder, authorizeEntry, inspectAuthEntry, rpc, scValToNative, xdr,
} from "@stellar/stellar-sdk";
import type { AssembledTransaction, Result } from "@stellar/stellar-sdk/contract";
import { Client as Bindings, Errors } from "./bindings.js";

export { Bindings, Errors };
export { ControlAccountClient, ControlKey, controlConstructorArgs } from "./control.js";
export { ExchangeClient, ExchangeErrors, RATE_SCALE, exchangeConstructorArgs } from "./exchange.js";
export { Parcel, RefundReason, Status } from "./bindings.js";
export type {
  Backer, Config, Extension, Fan, Item, Order, PostageRequest, Quote, Terms, Tracking, Windows,
} from "./bindings.js";

type Methods = Omit<Bindings, "options" | "fromJSON" | "spec" | "invoke" | "txFromJSON" | "txFromXDR">;
export type FunctionName = {
  [K in keyof Methods]: Methods[K] extends (...args: any[]) => Promise<AssembledTransaction<any>> ? K : never;
}[keyof Methods] & string;
export type Args<K extends FunctionName> =
  Parameters<Bindings[K]> extends [infer First, any?] ? (First extends { [key: string]: any } ? First : {}) : {};
type Unwrap<T> = T extends Result<infer U> ? U : T;
export type Value<K extends FunctionName> =
  Awaited<ReturnType<Bindings[K]>> extends AssembledTransaction<infer T> ? Unwrap<T> : never;

export interface Sent<T> {
  hash: string;
  value: T;
}

/** Signs authorisation entries for a control-account. */
export interface ControlSigner {
  account: string;
  sign(payload: Uint8Array): Uint8Array;
}

const NOBODY = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** An error raised by the contract itself, for example `TooEarly`. */
export class ContractError extends Error {
  constructor(readonly code: number, readonly fn: string) {
    super(`${fn}: ${(Errors as Record<number, { message: string }>)[code]?.message ?? `contract error ${code}`}`);
  }
}

/** Signs, sends and confirms transactions through Stellar RPC. */
export class Network {
  readonly server: rpc.Server;
  private queues = new Map<string, Promise<unknown>>();
  private running = 0;

  constructor(readonly rpcUrl: string, readonly passphrase: string, private maxParallel = 10) {
    this.server = new rpc.Server(rpcUrl);
  }

  /** Close time of the latest ledger, in seconds. */
  async now(): Promise<number> {
    const health = await this.retryRead(() => this.server.getHealth());
    // Returned by the RPC server but missing from the SDK's type.
    return Number((health as { latestLedgerCloseTime?: string }).latestLedgerCloseTime);
  }

  async waitUntil(time: number): Promise<void> {
    while ((await this.now()) < time) await sleep(2_000);
  }

  async simulate(operation: xdr.Operation, label: string): Promise<xdr.ScVal | undefined> {
    const tx = new TransactionBuilder(new Account(NOBODY, "0"), { fee: "100", networkPassphrase: this.passphrase })
      .addOperation(operation).setTimeout(60).build();
    const result = await this.retryRead(() => this.server.simulateTransaction(tx));
    if (rpc.Api.isSimulationError(result)) throw this.toError(result.error, label);
    return result.result?.retval;
  }

  /** One transaction at a time per account, several accounts in parallel. */
  submit(
    signer: Keypair, operations: xdr.Operation[], label: string, control?: ControlSigner,
  ): Promise<Sent<xdr.ScVal | undefined>> {
    const key = signer.publicKey();
    const previous = this.queues.get(key) ?? Promise.resolve();
    const next = previous.catch(() => {}).then(() => this.submitNow(signer, operations, label, control));
    this.queues.set(key, next);
    return next;
  }

  private async submitNow(signer: Keypair, operations: xdr.Operation[], label: string, control?: ControlSigner) {
    while (this.running >= this.maxParallel) await sleep(200);
    this.running++;
    try {
      let lastError: unknown;
      for (let attempt = 1; attempt <= 4; attempt++) {
        const tx = await this.prepare(signer, operations, label, control);
        tx.sign(signer);
        const hash = Buffer.from(tx.hash()).toString("hex");
        const outcome = await this.sendAndWait(tx, hash);
        if (outcome.status === "SUCCESS") {
          return { hash, value: outcome.returnValue };
        }
        // Another transaction may have changed the state after the simulation,
        // so simulate again. A real contract error then shows up right there.
        lastError = new Error(`${label}: transaction ${hash} ended as ${outcome.status}`);
        await sleep(1_000 * attempt);
      }
      throw lastError;
    } finally {
      this.running--;
    }
  }

  /** Simulates a call and returns it with the control-account's entries signed. */
  async authorise(call: xdr.Operation, control: ControlSigner, label: string): Promise<xdr.Operation> {
    return (await this.authoriseEach(call, [control], label))[0];
  }

  /** The same recorded call signed by several signers, for comparing them. */
  async authoriseEach(call: xdr.Operation, signers: ControlSigner[], label: string): Promise<xdr.Operation[]> {
    const tx = new TransactionBuilder(new Account(NOBODY, "0"), { fee: "100", networkPassphrase: this.passphrase })
      .addOperation(call).setTimeout(60).build();
    const [operation] = tx.operations;
    if (operation.type !== "invokeHostFunction") throw new Error(`${label}: not a contract call`);
    const recorded = await this.retryRead(() => this.server.simulateTransaction(tx));
    if (rpc.Api.isSimulationError(recorded)) throw this.toError(recorded.error, label);
    const { sequence } = await this.retryRead(() => this.server.getLatestLedger());
    return Promise.all(signers.map(async (signer) => Operation.invokeHostFunction({
      func: operation.func,
      auth: await Promise.all((recorded.result?.auth ?? []).map((entry) =>
        inspectAuthEntry(entry).address !== signer.account ? entry : authorizeEntry(
          entry,
          async (_preimage, payload) => ({ signatureScVal: xdr.ScVal.scvBytes(signer.sign(payload)) }),
          sequence + 60,
          this.passphrase,
        ))),
    })));
  }

  private async prepare(
    signer: Keypair, operations: xdr.Operation[], label: string, control?: ControlSigner,
  ): Promise<Transaction> {
    // The simulation below then runs the signature check and measures its cost.
    if (control) operations = [await this.authorise(operations[0], control, label)];
    const account = await this.retryRead(() => this.server.getAccount(signer.publicKey()));
    const builder = new TransactionBuilder(account, { fee: "10000", networkPassphrase: this.passphrase });
    for (const operation of operations) builder.addOperation(operation);
    const tx = builder.setTimeout(60).build();
    if (tx.operations[0].type !== "invokeHostFunction") return tx;

    const simulated = await this.retryRead(() => this.server.simulateTransaction(tx));
    if (rpc.Api.isSimulationError(simulated)) throw this.toError(simulated.error, label);
    // Headroom for others joining or paying in the same ledger, which makes the
    // shared order entry a little larger than it was in the simulation.
    const { resources, resourceFee } = simulated.transactionData.build();
    simulated.transactionData = new SorobanDataBuilder(simulated.transactionData.build())
      .setResources(
        Math.min(400_000_000, Math.ceil(resources.instructions * 1.2) + 500_000),
        resources.diskReadBytes,
        Math.min(132_096, resources.writeBytes + 2_000),
      )
      .setResourceFee(((BigInt(resourceFee) * 13n) / 10n + 200_000n).toString());
    return rpc.assembleTransaction(tx, simulated).build();
  }

  async sendAndWait(tx: Transaction, hash: string): Promise<{ status: string; returnValue?: xdr.ScVal }> {
    for (let attempt = 0; attempt < 10; attempt++) {
      const sent = await this.retryRead(() => this.server.sendTransaction(tx));
      if (sent.status === "PENDING" || sent.status === "DUPLICATE") break;
      if (sent.status === "ERROR") {
        // A resend of a transaction that was applied meanwhile also ends here.
        const found = await this.retryRead(() => this.server.getTransaction(hash));
        if (found.status === "NOT_FOUND") return { status: "REJECTED" };
        break;
      }
      await sleep(2_000);
    }
    // Poll until the transaction's own 60 second time limit has passed, so a
    // retry can never apply the same action twice.
    for (let i = 0; i < 80; i++) {
      const found = await this.retryRead(() => this.server.getTransaction(hash));
      if (found.status === "SUCCESS") return { status: "SUCCESS", returnValue: found.returnValue };
      if (found.status === "FAILED") return { status: "FAILED" };
      await sleep(1_000);
    }
    return { status: "EXPIRED" };
  }

  private async retryRead<T>(call: () => Promise<T>): Promise<T> {
    for (let attempt = 1; ; attempt++) {
      try {
        return await call();
      } catch (error) {
        if (attempt >= 6) throw error;
        await sleep(700 * attempt);
      }
    }
  }

  private toError(message: string, label: string): Error {
    const code = /Error\(Contract, #(\d+)\)/.exec(message)?.[1];
    return code ? new ContractError(Number(code), label) : new Error(`${label}: ${message}`);
  }
}

export class FanOrdersClient {
  private readonly bindings: Bindings;
  private readonly contract: Contract;

  constructor(readonly network: Network, readonly contractId: string) {
    this.bindings = new Bindings({ contractId, networkPassphrase: network.passphrase, rpcUrl: network.rpcUrl });
    this.contract = new Contract(contractId);
  }

  /**
   * Calls a function that changes something. Resolves once it is confirmed.
   * For attestor and resolver functions, `signer` pays the fee and `control`
   * signs for the control-account.
   */
  async send<K extends FunctionName>(
    signer: Keypair, name: K, args: Args<K>, control?: ControlSigner,
  ): Promise<Sent<Value<K>>> {
    const { hash, value } = await this.network.submit(signer, [this.operation(name, args)], name, control);
    return { hash, value: this.decode(name, value) };
  }

  /** Calls a function without sending a transaction. */
  async read<K extends FunctionName>(name: K, args: Args<K>): Promise<Value<K>> {
    return this.decode(name, await this.network.simulate(this.operation(name, args), name));
  }

  operation(name: string, args: object): xdr.Operation {
    return this.contract.call(name, ...this.bindings.spec.funcArgsToScVals(name, args));
  }

  private decode<K extends FunctionName>(name: K, value: xdr.ScVal | undefined): Value<K> {
    if (!value) return undefined as Value<K>;
    const native = this.bindings.spec.funcResToNative(name, value);
    return typeof native?.unwrap === "function" ? native.unwrap() : native;
  }
}

/** Uploads a Wasm file and returns its hash. */
export async function uploadWasm(network: Network, signer: Keypair, wasm: Buffer): Promise<Sent<Buffer>> {
  const { hash, value } = await network.submit(signer, [Operation.uploadContractWasm({ wasm })], "upload");
  return { hash, value: Buffer.from(scValToNative(value!)) };
}

/** Encodes the constructor arguments of the fan-orders contract. */
export function constructorArgs(args: Parameters<typeof Bindings.deploy>[0]): xdr.ScVal[] {
  const bindings = new Bindings({
    contractId: "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD2KM",
    networkPassphrase: "unused",
    rpcUrl: "https://localhost",
  });
  return bindings.spec.funcArgsToScVals("__constructor", args);
}
