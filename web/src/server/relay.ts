import "server-only";
import { Account, Address, Operation, TransactionBuilder, hash, rpc, xdr } from "@stellar/stellar-sdk";
import config from "../config/testnet.json";
import { isGoogleAccount } from "./google";
import { Refused } from "./limits";
import { ACCOUNT_WASM, DEPLOYER, VERIFIER, accountOf } from "./passkey";

const CHANNELS = "https://channels.openzeppelin.com/testnet";
const ORDERS = new Set(`open_order join leave fund_deposit refund_batch record_receipt record_box_photo request_postage
  pay_postage release_postage submit_tracking confirm_parcel complete_parcel open_dispute timeout_dispute declare_default
  default_batch refund_undelivered lapse_parcel cancel_order close_order return_shipping pay_shipping propose_extension
  approve_extension claim_credit`.split(/\s+/));
const EXCHANGE = new Set(["join_with", "postage_with", "deposit_with", "change_back", "leave_with"]);
const MAX_FEE = 1_000_000_000n; // 100 test XLM. A join in another currency reserves about 13.
const NOBODY = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";
const no = () => new Refused("Not allowed.", 403);
const same = (a: Uint8Array, b: Uint8Array) => Buffer.from(a).equals(Buffer.from(b));

/** A new account made from one passkey, exactly as the Smart Account Kit makes it. Returns its address. */
function checkDeploy(func: xdr.HostFunction, auth: xdr.SorobanAuthorizationEntry[]): string {
  if (func.type !== "hostFunctionTypeCreateContractV2" || auth.length !== 1) throw no();
  const { executable, contractIdPreimage: from, constructorArgs: args } = func.createContractV2;
  if (executable.type !== "contractExecutableWasm" || Buffer.from(executable.wasmHash.toBytes()).toString("hex") !== ACCOUNT_WASM) throw no();
  if (from.type !== "contractIdPreimageFromAddress" || Address.fromScAddress(from.fromAddress.address).toString() !== DEPLOYER) throw no();
  if (args.length !== 2 || args[0].type !== "scvVec" || args[1].type !== "scvMap" || args[1].map?.length) throw no();
  const signers = args[0].vec ?? [];
  const signer = signers.length === 1 && signers[0].type === "scvVec" ? signers[0].vec ?? [] : [];
  if (signer.length !== 3 || signer[0].type !== "scvSymbol" || signer[0].sym.toString() !== "External"
    || signer[1].type !== "scvAddress" || Address.fromScAddress(signer[1].address).toString() !== VERIFIER
    || signer[2].type !== "scvBytes") throw no();
  const key = signer[2].bytes.toBytes();
  if (key.length <= 65 || key.length > 65 + 1023 || key[0] !== 4) throw no();
  const credentialId = key.subarray(65);
  if (!same(hash(credentialId), from.fromAddress.salt.toBytes())) throw no();
  const { credentials, rootInvocation: root } = auth[0];
  if (credentials.type !== "sorobanCredentialsAddress" || Address.fromScAddress(credentials.address.address).toString() !== DEPLOYER
    || root.subInvocations.length || root.function.type !== "sorobanAuthorizedFunctionTypeCreateContractV2HostFn"
    || !same(root.function.createContractV2HostFn.toXdr(), func.createContractV2.toXdr())) throw no();
  return accountOf(credentialId);
}

/** A call to one of our two contracts, and signatures for exactly that call, by a contract account or a Google user's. */
async function checkCall(func: xdr.HostFunction, auth: xdr.SorobanAuthorizationEntry[]) {
  if (func.type !== "hostFunctionTypeInvokeContract") throw no();
  const call = func.invokeContract;
  if (call.contractAddress.type !== "scAddressTypeContract") throw no();
  const target = Address.fromScAddress(call.contractAddress).toString(), name = call.functionName.toString();
  if (!(target === config.fanOrders && ORDERS.has(name)) && !(target === config.exchange && EXCHANGE.has(name))) throw no();
  for (const { credentials, rootInvocation: root } of auth) {
    if (credentials.type !== "sorobanCredentialsAddress" && credentials.type !== "sorobanCredentialsAddressV2") throw no();
    if (root.function.type !== "sorobanAuthorizedFunctionTypeContractFn"
      || !same(root.function.contractFn.toXdr(), call.toXdr())) throw no();
    const { address } = credentials.type === "sorobanCredentialsAddress" ? credentials.address : credentials.addressV2;
    if (address.type !== "scAddressTypeContract"
      && !(address.type === "scAddressTypeAccount" && await isGoogleAccount(Address.fromScAddress(address).toString()))) throw no();
  }
}

/** Simulating first means a call that cannot work never reaches the relay. */
async function simulate(func: xdr.HostFunction, auth: xdr.SorobanAuthorizationEntry[]) {
  const tx = new TransactionBuilder(new Account(NOBODY, "0"), { fee: "100", networkPassphrase: config.passphrase })
    .addOperation(Operation.invokeHostFunction({ func, auth })).setTimeout(60).build();
  const result = await new rpc.Server(config.rpcUrl).simulateTransaction(tx);
  if (!rpc.Api.isSimulationSuccess(result)) throw new Refused(result.error ?? "simulation failed", 422);
  if (BigInt(result.minResourceFee) > MAX_FEE) throw no();
}

/** A signature works once, so the same call can be sent again when the relay itself has a hiccup. */
async function send(body: string) {
  const until = Date.now() + 50_000;
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(`${CHANNELS}/`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${process.env.CHANNELS_API_KEY}` },
      body, signal: AbortSignal.timeout(until - Date.now()),
    });
    const answer = await response.json().catch(() => null);
    if (answer || response.status < 500 || attempt === 3 || Date.now() > until - 25_000) return { response, answer };
    await new Promise((resolve) => setTimeout(resolve, 1_000 * attempt));
  }
}

export async function relay(body: unknown): Promise<{ data: { transactionId: string; hash: string; status: string }; deployed?: string }> {
  const { func: rawFunc, auth: rawAuth, ...rest } = (body ?? {}) as Record<string, unknown>;
  if (Object.keys(rest).length || typeof rawFunc !== "string" || !Array.isArray(rawAuth) || rawAuth.length > 8
    || !rawAuth.every((entry) => typeof entry === "string")) throw no();
  let func: xdr.HostFunction, auth: xdr.SorobanAuthorizationEntry[];
  try {
    func = xdr.HostFunction.fromXdr(rawFunc, "base64");
    auth = rawAuth.map((entry) => xdr.SorobanAuthorizationEntry.fromXdr(entry, "base64"));
  } catch {
    throw no();
  }
  const deployed = func.type === "hostFunctionTypeCreateContractV2" ? checkDeploy(func, auth) : (await checkCall(func, auth), undefined);
  await simulate(func, auth);

  const { response, answer } = await send(JSON.stringify({ params: { func: rawFunc, auth: rawAuth } }));
  if (!answer?.success || !answer.data?.hash) {
    console.error("Relay refused", response.status, String(answer?.error ?? "").slice(0, 300));
    // A hash means it was sent, so the browser has to look it up instead of trying again.
    const sent = answer?.data?.hash ?? answer?.data?.details?.hash;
    if (sent) return { data: { transactionId: sent, hash: sent, status: "pending" }, deployed };
    throw new Refused("relay", 502);
  }
  const { transactionId, hash: sent, status } = answer.data;
  return { data: { transactionId: transactionId ?? sent, hash: sent, status: status ?? "pending" }, deployed };
}
