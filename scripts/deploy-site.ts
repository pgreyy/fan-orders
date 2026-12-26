/**
 * Deploys the contracts behind the website to Stellar testnet.
 *
 * Public IDs go to web/src/config/testnet.json. Secrets the site needs go to
 * web/.env.local. The resolver key and both recovery keys go to _private/ and
 * are never given to the site. Git ignores both places.
 *
 * `npm run deploy:site -- --keep` only replaces the order and exchange contracts.
 * It keeps the test currencies, so everyone's balances stay, and the attestor,
 * the resolver and all keys. New orders get numbers no earlier order had.
 */
import { randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";
import { Address, Keypair, Networks, nativeToScVal } from "@stellar/stellar-sdk";
import {
  ControlKey, Network, constructorArgs, controlConstructorArgs, exchangeConstructorArgs, uploadWasm,
} from "../client/src/index.js";
import { CONFIG_FILE, CURRENCIES, FLOAT_USD, ONE, deployContract, fund, log, mint, readEnv, writeEnv } from "./shared.js";

const RPC_URL = "https://soroban-testnet.stellar.org";
const CHANNELS_URL = "https://channels.openzeppelin.com/testnet";

/** Seconds. Short, so a whole order can be tried in one sitting. An order can give up to 60 days for `lock_deposit`. */
const WINDOWS = {
  lock_deposit: 900, pay_postage: 1800, delivered_complete: 900, dispute_from: 900,
  undelivered_refund: 3600, resolve: 900, default_grace: 60, max_extension: 3600,
};

const net = new Network(RPC_URL, Networks.TESTNET);
const before = readEnv();
const keep = process.argv.includes("--keep");
const old = keep ? JSON.parse(readFileSync(CONFIG_FILE, "utf8")) : null;
const operator = keep ? Keypair.fromSecret(before.OPERATOR_SECRET) : Keypair.random();
const minter = keep ? Keypair.fromSecret(before.MINTER_SECRET) : Keypair.random();
const seeds = Object.fromEntries(
  ["attestor", "attestorRecovery", "resolver", "resolverRecovery"].map((name) => [name, randomBytes(32)]));
const key = (name: string) => new ControlKey(seeds[name]);

/** The number of the first order: the thousand after the newest order in the site's database, plus one. */
async function firstOrder(): Promise<bigint> {
  if (!before.DATABASE_URL) return 1n;
  const sql = neon(before.DATABASE_URL);
  const [{ there }] = await sql`select to_regclass('orders') is not null as there`;
  if (!there) return 1n;
  const [{ newest }] = await sql`select coalesce(max(id), 0)::int as newest from orders`;
  return newest ? BigInt((Math.floor(newest / 1_000) + 1) * 1_000 + 1) : 1n;
}
const first = await firstOrder();

if (!keep) {
  log("Creating the operator and minter accounts");
  await Promise.all([operator, minter].map((account) => fund(net, account.publicKey())));

  // Saved before anything is deployed, so a failed run never loses a key in use.
  mkdirSync("_private", { recursive: true, mode: 0o700 });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  writeFileSync(`_private/site-keys-${stamp}.json`, JSON.stringify({
    resolverSeed: seeds.resolver.toString("hex"),
    attestorRecoverySeed: seeds.attestorRecovery.toString("hex"),
    resolverRecoverySeed: seeds.resolverRecovery.toString("hex"),
  }, null, 2), { mode: 0o600 });
}

const target = "target/wasm32v1-none/release";
const mock = (name: string) => `contracts/${name}/target/wasm32v1-none/release/${name.replace("-", "_")}.wasm`;
const upload = async (file: string, signer: Keypair) => (await uploadWasm(net, signer, readFileSync(file))).value;
const [[escrow, exchange, control], [usdWasm, tokenWasm]] = await Promise.all([
  Promise.all(["fan_orders", "exchange", ...(keep ? [] : ["control_account"])].map((n) => upload(`${target}/${n}.wasm`, operator))),
  Promise.all(keep ? [] : ["mock-usdc", "mock-token"].map((n) => upload(mock(n), minter))),
]);
log("Contract code uploaded");

const minterArg = new Address(minter.publicKey()).toScVal();
const deployTokens = async () => {
  const usd = await deployContract(net, minter, usdWasm, [minterArg], "test dollars");
  const others: [string, string][] = [];
  for (const [code, { name }] of Object.entries(CURRENCIES)) {
    const args = [minterArg, nativeToScVal(`Test ${name} (testnet, no value)`), nativeToScVal(`t${code}`)];
    others.push([code, await deployContract(net, minter, tokenWasm, args, `t${code}`)]);
  }
  return { USD: usd, ...Object.fromEntries(others) } as Record<string, string>;
};
const deployControl = async () => [
  await deployContract(net, operator, control, controlConstructorArgs(key("attestor"), key("attestorRecovery"),
    ["set_id_flag", "confirm_box", "mark_delivered", "reject_tracking"]), "attestor control-account"),
  await deployContract(net, operator, control,
    controlConstructorArgs(key("resolver"), key("resolverRecovery"), ["resolve_dispute"]), "resolver control-account"),
];
const [tokens, [attestor, resolver]]: [Record<string, string>, string[]] = keep ? [old.tokens, [old.attestor, old.resolver]]
  : await Promise.all([deployTokens(), deployControl()]);

const fanOrders = await deployContract(net, operator, escrow, constructorArgs({
  attestor, resolver, app_wallet: operator.publicKey(), tokens: [tokens.USD],
  windows: Object.fromEntries(Object.entries(WINDOWS).map(([k, v]) => [k, BigInt(v)])) as never,
  first_order: first,
}), "fan-orders");

const rates = Object.entries(CURRENCIES).map(([code, { rate }]) => ({
  code, scaled: BigInt(Math.round(rate * Number(ONE))),
}));
const exchangeId = await deployContract(net, operator, exchange, exchangeConstructorArgs({
  admin: minter.publicKey(), orders: fanOrders, usd: tokens.USD,
  rates: rates.map(({ code, scaled }) => [tokens[code], scaled] as const),
}), "exchange");

await mint(net, minter, tokens.USD, [exchangeId], FLOAT_USD * ONE);
for (const { code, scaled } of rates) await mint(net, minter, tokens[code], [exchangeId], FLOAT_USD * scaled);
log("Exchange filled with test money");

writeFileSync(CONFIG_FILE, JSON.stringify({
  network: "testnet",
  rpcUrl: RPC_URL,
  passphrase: Networks.TESTNET,
  fanOrders, exchange: exchangeId, attestor, resolver, tokens,
  rates: { USD: 1, ...Object.fromEntries(Object.entries(CURRENCIES).map(([code, { rate }]) => [code, rate])) },
  windows: WINDOWS,
  firstOrder: Number(first),
}, null, 2) + "\n");

let relayKey = before.CHANNELS_API_KEY;
if (!relayKey) {
  const answer = await (await fetch(`${CHANNELS_URL}/gen`)).json() as { apiKey?: string };
  if (!answer.apiKey) throw new Error("The relay did not return a testnet key");
  relayKey = answer.apiKey;
}
writeEnv({
  OPERATOR_SECRET: operator.secret(),
  ATTESTOR_KEY: keep ? before.ATTESTOR_KEY : seeds.attestor.toString("hex"),
  MINTER_SECRET: minter.secret(),
  CHANNELS_API_KEY: relayKey,
  ADDRESS_KEY: before.ADDRESS_KEY ?? randomBytes(32).toString("hex"),
  SESSION_SECRET: before.SESSION_SECRET ?? randomBytes(32).toString("hex"),
  NEXT_PUBLIC_RP_ID: before.NEXT_PUBLIC_RP_ID ?? "localhost",
  NEXT_PUBLIC_SITE_URL: before.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
});
log(`Done. IDs are in ${CONFIG_FILE}, ${keep ? "all keys stayed the same" : "site secrets in web/.env.local, the other keys in _private/"}.`);
