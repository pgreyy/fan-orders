/**
 * Testnet demo. Deploys a mock USDC, two control-accounts and the fan-orders
 * contract with SHORT DEMO TIME WINDOWS. Runs four orders, replaces the
 * attestor's active key and writes DEPLOYMENTS.md.
 *
 * All accounts are created for this run. Their keys stay in memory and are
 * never written anywhere.
 */
import { createHash, randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import {
  Address, Contract, Keypair, Networks, Operation, TransactionBuilder, nativeToScVal, rpc, scValToNative, xdr,
} from "@stellar/stellar-sdk";
import {
  ControlAccountClient, ControlKey, FanOrdersClient, Network, Status, constructorArgs, controlConstructorArgs, uploadWasm,
} from "../client/src/index.js";

const USDC = 10_000_000n;
const usd = (amount: bigint) => (Number(amount) / 1e7).toString();
const PRICE = 18n * USDC;
const SHIPPING = 2n * USDC;
const PURCHASE = PRICE + SHIPPING;
const FEE = 2n * USDC;
const APP_FEE = (PURCHASE * 2n) / 100n;
const PAID = PURCHASE + FEE + APP_FEE;
const POSTAGE = 3n * USDC;

interface DemoItem { name: string; price: bigint; shipping: bigint }
const ALBUM: DemoItem = { name: "K-pop album", price: PRICE, shipping: SHIPPING };
const CARD_BOX: DemoItem = { name: "sealed Japanese card box", price: 17n * USDC, shipping: 3n * USDC };

const WINDOWS = {
  lock_deposit: 120n,
  pay_postage: 300n,
  delivered_complete: 120n,
  dispute_from: 120n,
  undelivered_refund: 600n,
  resolve: 120n,
  default_grace: 20n,
  max_extension: 300n,
};

const net = new Network("https://soroban-testnet.stellar.org", Networks.TESTNET);
const started = Date.now();
const log = (text: string) => console.log(`[${String(Math.round((Date.now() - started) / 1000)).padStart(4)}s] ${text}`);
const sha256 = (text: string) => createHash("sha256").update(text).digest();
const keys = (count: number) => Array.from({ length: count }, () => Keypair.random());
const ids = (list: Keypair[]) => list.map((k) => k.publicKey());
const txLink = (hash: string) => `https://stellar.expert/explorer/testnet/tx/${hash}`;

function check(condition: boolean, message: string) {
  if (!condition) throw new Error(`Check failed: ${message}`);
}

// ---- Report ----

interface Section { title: string; order?: bigint; result: string; rows: [string, string][] }
const sections: Section[] = [];

function section(title: string): Section & { add(step: string, hash: string): void } {
  const s = {
    title, result: "", rows: [] as [string, string][],
    add(step: string, hash: string) {
      s.rows.push([step, hash]);
      log(`${title.split(":")[0]}: ${step}`);
    },
  };
  sections.push(s);
  return s;
}

// ---- Setup ----

const deployer = Keypair.random();
// Pays network fees for the attestor and the resolver. It has no power over them.
const [operator, appWallet, backer, organiserA, organiserB, organiserC] = keys(6);
const attestorRecovery = new ControlKey();
const resolverKey = new ControlKey();
let attestorKey = new ControlKey();
const fansA = keys(3);
const fansC = keys(5);
const fansD = keys(40);
const fansB = fansD.slice(0, 20);
const everyone = [operator, appWallet, backer, organiserA, organiserB, organiserC, ...fansA, ...fansC, ...fansD];

async function deploy(wasmHash: Buffer, args: xdr.ScVal[], label: string) {
  const { hash, value } = await net.submit(deployer, [
    Operation.createCustomContract({
      address: new Address(deployer.publicKey()), wasmHash, salt: randomBytes(32), constructorArgs: args,
    }),
  ], label);
  return { hash, id: scValToNative(value!) as string };
}

log("Funding a fresh testnet account and creating the demo accounts");
for (let attempt = 1; ; attempt++) {
  // The public testnet faucet sometimes answers with a server error.
  try {
    await net.server.requestAirdrop(deployer.publicKey());
    break;
  } catch (error) {
    if (attempt === 10) throw new Error(`The testnet faucet did not answer: ${(error as Error).message}`);
    log(`Faucet not available, trying again (${attempt})`);
    await new Promise((resolve) => setTimeout(resolve, 5_000));
  }
}
await net.submit(deployer, everyone.map((k) =>
  Operation.createAccount({ destination: k.publicKey(), startingBalance: "100" })), "create accounts");

const wasm = readFileSync("target/wasm32v1-none/release/fan_orders.wasm");
const mockWasm = readFileSync("contracts/mock-usdc/target/wasm32v1-none/release/mock_usdc.wasm");
const mockUpload = await uploadWasm(net, deployer, mockWasm);
const mock = await deploy(mockUpload.value, [new Address(deployer.publicKey()).toScVal()], "deploy mock USDC");
log(`Mock USDC: ${mock.id}`);
const controlUpload = await uploadWasm(net, deployer, readFileSync("target/wasm32v1-none/release/control_account.wasm"));
const attestor = await deploy(controlUpload.value, controlConstructorArgs(attestorKey, attestorRecovery,
  ["set_id_flag", "confirm_box", "mark_delivered", "reject_tracking"]), "deploy attestor control-account");
const resolver = await deploy(controlUpload.value,
  controlConstructorArgs(resolverKey, new ControlKey(), ["resolve_dispute"]), "deploy resolver control-account");
log(`Attestor control-account: ${attestor.id}`);
log(`Resolver control-account: ${resolver.id}`);
const byAttestor = () => attestorKey.for(attestor.id);
const upload = await uploadWasm(net, deployer, wasm);
const main = await deploy(upload.value, constructorArgs({
  attestor: attestor.id,
  resolver: resolver.id,
  app_wallet: appWallet.publicKey(),
  tokens: [mock.id],
  windows: WINDOWS,
  first_order: 1n,
}), "deploy fan-orders");
log(`fan-orders: ${main.id}`);
const orders = new FanOrdersClient(net, main.id);
const token = new Contract(mock.id);

const mint = (to: Keypair[], amount: bigint) => net.submit(deployer, [
  token.call("mint_many", nativeToScVal(ids(to).map((id) => new Address(id))), nativeToScVal(amount, { type: "i128" })),
], "mint");
const balance = async (id: string): Promise<bigint> =>
  scValToNative((await net.simulate(token.call("balance", new Address(id).toScVal()), "balance"))!);
const balances = (list: Keypair[]) => Promise.all(list.map((k) => balance(k.publicKey())));

await mint([backer, organiserA, organiserB, organiserC], 2_000n * USDC);
for (const group of [[...fansA, ...fansC], fansD.slice(0, 20), fansD.slice(20)]) await mint(group, 200n * USDC);
for (const organiser of [organiserA, organiserB, organiserC]) {
  await orders.send(operator, "set_id_flag", {
    organiser: organiser.publicKey(), valid_until: BigInt(await net.now()) + 86_400n,
  }, byAttestor());
}

// ---- Shared steps ----

async function open(s: ReturnType<typeof section>, organiser: Keypair, minUnits: number, joinSeconds: number, postSeconds: number, items: DemoItem[] = [ALBUM]) {
  const deadline = (await net.now()) + joinSeconds;
  const { hash, value } = await orders.send(organiser, "open_order", {
    organiser: organiser.publicKey(),
    terms: {
      token: mock.id,
      items: items.map((item) => ({ price: item.price, group_shipping: item.shipping, max_quantity: 100 })),
      min_units: minUnits,
      join_deadline: BigInt(deadline),
      lock_deposit: WINDOWS.lock_deposit,
      ship_by: BigInt(deadline) + WINDOWS.lock_deposit + BigInt(postSeconds),
      fee_per_unit: FEE,
      max_postage: 5n * USDC,
    },
  });
  s.order = value;
  const names = items.map((item) => `${item.name} ${usd(item.price)} + ${usd(item.shipping)} group shipping`).join(", ");
  s.add(`Organiser opens the order (minimum ${minUnits} fans): ${names}`, hash);
  return { id: value, deadline };
}

async function joinAll(s: ReturnType<typeof section>, id: bigint, fans: Keypair[], itemCount = 1) {
  // Fans take turns between the items, one unit each.
  const sent = await Promise.all(fans.map((fan, i) => orders.send(fan, "join", {
    order_id: id, fan: fan.publicKey(),
    quantities: Array.from({ length: itemCount }, (_, item) => (i % itemCount === item ? 1 : 0)),
  })));
  s.add(`${fans.length} fans join, ${usd(PAID)} each (first of ${fans.length} transactions)`, sent[0].hash);
}

async function fund(s: ReturnType<typeof section>, id: bigint, from: Keypair, amount: bigint, who: string) {
  const { hash, value } = await orders.send(from, "fund_deposit", { order_id: id, from: from.publicKey(), amount });
  s.add(`${who} puts ${usd(amount)} into the deposit${value === Status.Active ? ", which releases the purchase money" : ""}`, hash);
}

async function confirmBox(s: ReturnType<typeof section>, id: bigint, organiser: Keypair) {
  s.add("Box photo hash recorded",
    (await orders.send(organiser, "record_box_photo", { order_id: id, hash: sha256(`demo box photo ${id}`) })).hash);
  s.add("Attestor confirms the box", (await orders.send(operator, "confirm_box", { order_id: id }, byAttestor())).hash);
}

async function askPostage(s: ReturnType<typeof section>, id: bigint, organiser: Keypair, fans: Keypair[]) {
  for (let i = 0; i < fans.length; i += 20) {
    const requests = ids(fans.slice(i, i + 20)).map((fan) => ({ fan, amount: POSTAGE }));
    const { hash } = await orders.send(organiser, "request_postage", { order_id: id, requests });
    s.add(`Organiser requests ${usd(POSTAGE)} home postage from ${requests.length} fans`, hash);
  }
  const paid = await Promise.all(fans.map((fan) =>
    orders.send(fan, "pay_postage", { order_id: id, fan: fan.publicKey() })));
  s.add(`${fans.length} fans pay postage (first of ${fans.length} transactions)`, paid[0].hash);
}

async function post(s: ReturnType<typeof section>, id: bigint, organiser: Keypair, fans: Keypair[], withPostage: boolean) {
  if (withPostage) {
    const { hash } = await orders.send(organiser, "release_postage", { order_id: id, fans: ids(fans) });
    s.add(`Postage released for ${fans.length} parcels`, hash);
  }
  const { hash } = await orders.send(organiser, "submit_tracking", {
    order_id: id, parcels: ids(fans).map((fan) => ({ fan, hash: sha256(`demo tracking ${id} ${fan}`) })),
  });
  s.add(`Organiser submits tracking for ${fans.length} parcels`, hash);
}

async function confirmAll(s: ReturnType<typeof section>, id: bigint, fans: Keypair[]) {
  const sent = await Promise.all(fans.map((fan) =>
    orders.send(fan, "confirm_parcel", { order_id: id, fan: fan.publicKey() })));
  s.add(`${fans.length} fans confirm their parcels (first of ${fans.length} transactions)`, sent[0].hash);
}

async function close(s: ReturnType<typeof section>, id: bigint, by: Keypair) {
  const { hash } = await orders.send(by, "close_order", { order_id: id });
  s.add("Order closed, deposit returned to its owners", hash);
}

/** Money in must equal money out, with nothing left behind in the order. */
async function settled(id: bigint) {
  const order = await orders.read("get_order", { order_id: id });
  check(order.money_in > 0n && order.money_in === order.money_out, `order ${id} money in = money out`);
  return `Money in ${usd(order.money_in)} = money out ${usd(order.money_out)}.`;
}

// ---- The four orders ----

const a = section("Order A: minimum missed, everyone refunded");
const b = section("Order B: successful, 20 fans and one backer");
const c = section("Order C: one disputed parcel, refunded");

const openA = await open(a, organiserA, 10, 50, 600);
const openC = await open(c, organiserC, 5, 70, 600);
const openB = await open(b, organiserB, 20, 80, 900);

async function runA() {
  const before = await balances(fansA);
  await joinAll(a, openA.id, fansA);
  await net.waitUntil(openA.deadline);
  const { hash, value } = await orders.send(fansA[0], "refund_batch", { order_id: openA.id, limit: 20 });
  a.add("A fan triggers the refunds for everyone", hash);
  check(value === Status.Refunded, "order A is refunded");
  const after = await balances(fansA);
  check(after.every((x, i) => x === before[i]), "order A fans have all their money back");
  a.result = `3 of 10 needed fans joined. All 3 got their full ${usd(PAID)} back. ${await settled(openA.id)}`;
}

/** A backer cannot cover more than 25% of a deposit. */
async function refusesTooMuch(id: bigint, deposit: bigint) {
  const from = backer.publicKey();
  const refused = await net.simulate(orders.operation("fund_deposit", { order_id: id, from, amount: deposit / 4n + 1n }), "fund_deposit")
    .then(() => "", (error: Error) => error.message);
  check(refused.includes("BackersOverLimit"), "a backer cannot go over 25%");
}

async function runB() {
  const { id, deadline } = openB;
  const [backerBefore, organiserBefore] = await balances([backer, organiserB]);
  await joinAll(b, id, fansB);
  await net.waitUntil(deadline);
  const deposit = await orders.read("deposit_needed_now", { order_id: id });
  check(deposit === 400n * USDC, "order B deposit is 400, all of the purchase money");
  await refusesTooMuch(id, deposit);
  await fund(b, id, backer, deposit / 4n, "Backer");
  await fund(b, id, organiserB, (deposit * 3n) / 4n, "Organiser");
  b.add("Receipt hash recorded", (await orders.send(organiserB, "record_receipt", { order_id: id, hash: sha256("demo receipt") })).hash);
  await confirmBox(b, id, organiserB);
  await askPostage(b, id, organiserB, fansB);
  await post(b, id, organiserB, fansB.slice(0, 10), true);
  await post(b, id, organiserB, fansB.slice(10), true);
  await confirmAll(b, id, fansB);
  await close(b, id, organiserB);
  const [backerAfter, organiserAfter] = await balances([backer, organiserB]);
  const earned = backerAfter - backerBefore;
  check(earned === 6n * USDC, "backer earned 60% x 40 x 25% = 6");
  check(organiserAfter - organiserBefore === 400n * USDC + 34n * USDC + 20n * POSTAGE,
    "organiser B has the purchase money, 34 of the fees and the postage");
  const cap = await orders.read("organiser_cap", { organiser: organiserB.publicKey() });
  check(cap === 800n * USDC, "organiser cap is now 800");
  b.result = `All 20 parcels completed. The backer got the 100 deposit back plus ${usd(earned)}. ` +
    `The organiser's next cap is ${usd(cap)}. ${await settled(id)}`;
}

async function runC() {
  const { id, deadline } = openC;
  const [disputed, ...happy] = fansC;
  const before = await balance(disputed.publicKey());
  await joinAll(c, id, fansC);
  await net.waitUntil(deadline);
  await fund(c, id, organiserC, 100n * USDC, "Organiser");
  await post(c, id, organiserC, fansC, false);
  await confirmAll(c, id, happy);
  c.add("Attestor marks the last parcel delivered",
    (await orders.send(operator, "mark_delivered", { order_id: id, fans: [disputed.publicKey()] }, byAttestor())).hash);
  c.add("Fan disputes the parcel",
    (await orders.send(disputed, "open_dispute", { order_id: id, fan: disputed.publicKey() })).hash);
  c.add("Resolver decides for the fan, refund paid from the deposit",
    (await orders.send(operator, "resolve_dispute", { order_id: id, fan: disputed.publicKey(), refund: true },
      resolverKey.for(resolver.id))).hash);
  check((await balance(disputed.publicKey())) === before, "disputed fan has all their money back");
  await close(c, id, organiserC);
  c.result = `4 parcels completed. The disputing fan got ${usd(PURCHASE)} plus ${usd(FEE + APP_FEE)} locked fees back. ${await settled(id)}`;
}

async function runD() {
  const d = section("Order D: organiser from order B vanishes after 8 of 40 parcels, with one backer");
  const { id, deadline } = await open(d, organiserB, 40, 100, 10, [ALBUM, CARD_BOX]);
  await joinAll(d, id, fansD, 2);
  const order = await orders.read("get_order", { order_id: id });
  const cap = await orders.read("organiser_cap", { organiser: organiserB.publicKey() });
  const running = await orders.read("organiser_open_purchase", { organiser: organiserB.publicKey() });
  check(order.purchase === 800n * USDC && cap === order.purchase && running === cap, "order D is exactly at the cap");
  check(order.sold[0] === 20 && order.sold[1] === 20, "20 albums and 20 card boxes");
  await net.waitUntil(deadline);
  const deposit = await orders.read("deposit_needed_now", { order_id: id });
  check(deposit === 800n * USDC, "order D deposit is 800");
  const people = [backer, organiserB, appWallet], start = await balances(people);
  await refusesTooMuch(id, deposit);
  await fund(d, id, backer, deposit / 4n, "Backer");
  await fund(d, id, organiserB, (deposit * 3n) / 4n, "Organiser");
  const atStart = await orders.read("guaranteed_refund_bps", { order_id: id });
  await confirmBox(d, id, organiserB);
  await askPostage(d, id, organiserB, fansD);
  await post(d, id, organiserB, fansD.slice(0, 8), true);
  await confirmAll(d, id, fansD.slice(0, 8));
  const afterEight = await orders.read("guaranteed_refund_bps", { order_id: id });
  check(atStart === 10_000 && afterEight === 10_000, "guaranteed refund is 100% from the start");

  const left = fansD.slice(8);
  const before = await balances(left);
  await net.waitUntil(Number(order.terms.ship_by + WINDOWS.default_grace));
  d.add("A waiting fan declares the default",
    (await orders.send(left[0], "declare_default", { order_id: id, waiting_fan: left[0].publicKey() })).hash);
  for (let done = false, n = 1; !done; n++) {
    const sent = await orders.send(left[0], "default_batch", { order_id: id, limit: 20 });
    d.add(`Default batch ${n}${sent.value ? ", all fans paid" : ""}`, sent.hash);
    done = sent.value;
  }
  const after = await balances(left);
  check(after.every((x, i) => x - before[i] === PURCHASE + FEE + APP_FEE + POSTAGE), "all 32 fans are made whole");
  await close(d, id, left[0]);
  const record = await orders.read("organiser_record", { organiser: organiserB.publicKey() });
  check(record.defaulted, "organiser is barred from new orders");
  // The deposit paid 640 to fans. The 160 left and 2.4 of the fees go to the backer, the organiser gets none of it.
  const [backed, organised, app] = (await balances(people)).map((x, i) => x - start[i]);
  check(backed === -376n * (USDC / 10n), "the backer lost 37.6 of 200");
  check(organised === 200n * USDC + 136n * (USDC / 10n) + 8n * POSTAGE, "organiser B lost the whole 600 deposit");
  check(app === 8n * APP_FEE, "the app got the fees of 8 parcels");
  d.result = `20 fans bought the ${ALBUM.name} and 20 the ${CARD_BOX.name}, 20 per fan either way. The deposit was 800, 200 of it from a backer, so the guaranteed refund was 100% from the start. Each of the other 32 fans got the full ` +
    `${usd(PURCHASE)} back, plus ${usd(FEE + APP_FEE)} locked fees and ${usd(POSTAGE)} unreleased postage. ` +
    `The backer got 162.4 of the 200 back and lost 37.6. The organiser got nothing back from a deposit of 600 and can never open another order. ${await settled(id)}`;
}

// ---- Replacing the attestor's active key ----

async function replaceAttestorKey() {
  const k = section("Key replacement: attestor's active key");
  const [oldKey, newKey] = [attestorKey, new ControlKey()];
  const account = new ControlAccountClient(net, attestor.id);
  k.add("Recovery key replaces the active key",
    (await account.replaceActiveKey(operator, attestorRecovery, newKey.publicKey)).hash);
  check((await account.activeKey()).equals(Buffer.from(newKey.publicKey)), "the new key is stored");

  // The same call signed by both keys. The new key's simulation supplies the
  // resources for both, so the signature is the only difference.
  const organiser = organiserB.publicKey();
  const validUntil = BigInt(await net.now()) + 172_800n;
  const call = orders.operation("set_id_flag", { organiser, valid_until: validUntil });
  const [byOld, byNew] = await net.authoriseEach(call, [oldKey.for(attestor.id), newKey.for(attestor.id)], "set_id_flag");
  const build = async (operation: xdr.Operation) => new TransactionBuilder(
    await net.server.getAccount(operator.publicKey()), { fee: "10000", networkPassphrase: net.passphrase },
  ).addOperation(operation).setTimeout(60).build();
  const refused = await net.server.simulateTransaction(await build(byOld), undefined, "enforce");
  check(rpc.Api.isSimulationError(refused) && refused.error.includes("Error(Auth, InvalidAction)"), "old key fails simulation");
  const accepted = await net.server.simulateTransaction(await build(byNew), undefined, "enforce");
  check(!rpc.Api.isSimulationError(accepted), "new key passes simulation");
  const tx = rpc.assembleTransaction(await build(byOld), accepted).build();
  tx.sign(operator);
  const hash = Buffer.from(tx.hash()).toString("hex");
  check((await net.sendAndWait(tx, hash)).status === "FAILED", "old key is refused on chain");
  check((await orders.read("id_flag", { organiser })) !== validUntil, "the refused call changed nothing");
  k.add("Old key signs an ID flag: refused, the transaction failed", hash);

  attestorKey = newKey;
  k.add("New key signs the same ID flag: accepted",
    (await orders.send(operator, "set_id_flag", { organiser, valid_until: validUntil }, byAttestor())).hash);
  check((await orders.read("id_flag", { organiser })) === validUntil, "the new key works");
  k.result = "The recovery key replaced the active key. The old key was refused and the new key was accepted. " +
    "The new key also confirmed the box in order D.";
}

await Promise.all([runA(), runB(), runC()]);
await replaceAttestorKey();
await runD();
check((await balance(main.id)) === 0n, "the contract holds nothing at the end");
log("All checks passed. The contract holds 0.");

// ---- DEPLOYMENTS.md ----

const contractLink = (id: string) => `[${id}](https://stellar.expert/explorer/testnet/contract/${id})`;
writeFileSync("DEPLOYMENTS.md", `# Testnet deployment

Written by \`npm run demo\` on ${new Date().toISOString().slice(0, 10)}. Stellar **testnet** only.

**Demo deployment with short time windows.** They were set when the contract was deployed and \`get_config\` reports \`demo_windows: true\`. The standard windows are in the README.

| Contract | ID |
|---|---|
| fan-orders | ${contractLink(main.id)} |
| control-account for the attestor | ${contractLink(attestor.id)} |
| control-account for the resolver | ${contractLink(resolver.id)} |
| MOCK USDC, a test token with no value | ${contractLink(mock.id)} |

| Deployment step | Transaction |
|---|---|
| Upload fan-orders Wasm (\`${upload.value.toString("hex")}\`) | [${upload.hash}](${txLink(upload.hash)}) |
| Deploy fan-orders | [${main.hash}](${txLink(main.hash)}) |
| Upload control-account Wasm (\`${controlUpload.value.toString("hex")}\`) | [${controlUpload.hash}](${txLink(controlUpload.hash)}) |
| Deploy attestor control-account | [${attestor.hash}](${txLink(attestor.hash)}) |
| Deploy resolver control-account | [${resolver.hash}](${txLink(resolver.hash)}) |
| Deploy mock USDC | [${mock.hash}](${txLink(mock.hash)}) |

| Demo window | Seconds |
|---|---|
${Object.entries(WINDOWS).map(([name, seconds]) => `| ${name} | ${seconds} |`).join("\n")}

Amounts are in mock USDC. Every fan pays ${usd(PURCHASE)} purchase money, ${usd(FEE)} organiser fee and ${usd(APP_FEE)} app fee.
${sections.map((s) => `
## ${s.title}

${s.order ? `Order number ${s.order}. ` : ""}${s.result}

| Step | Transaction |
|---|---|
${s.rows.map(([step, hash]) => `| ${step} | [${hash.slice(0, 12)}…](${txLink(hash)}) |`).join("\n")}
`).join("")}`);
log("Wrote DEPLOYMENTS.md");
