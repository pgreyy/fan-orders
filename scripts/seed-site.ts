/**
 * Fills the site with real orders made by test accounts.
 *
 * Every organiser first finishes smaller orders, because the contract limits
 * what a new organiser may hold. Safe to run again: it uses the same test
 * accounts, adds fresh orders and hides the ones an earlier run made.
 *
 * `npm run seed:site -- --hold` keeps the new orders hidden and the old ones on
 * the site until `npm run seed:site -- publish` swaps them.
 *
 * Keys of the test accounts are saved in _private/, which git ignores.
 */
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";
import { Keypair, Operation } from "@stellar/stellar-sdk";
import { ControlKey, FanOrdersClient, Network, Status } from "../client/src/index.js";
import { migrate } from "./migrate.js";
import { CONFIG_FILE, ONE, fund, log, mint, readEnv } from "./shared.js";

const DAY = 86_400;
const config = JSON.parse(readFileSync(CONFIG_FILE, "utf8"));
const env = readEnv();
const sql = neon(env.DATABASE_URL);
const net = new Network(config.rpcUrl, config.passphrase, 14);
const orders = new FanOrdersClient(net, config.fanOrders);
const operator = Keypair.fromSecret(env.OPERATOR_SECRET);
const minter = Keypair.fromSecret(env.MINTER_SECRET);
const attestor = new ControlKey(Buffer.from(env.ATTESTOR_KEY, "hex")).for(config.attestor);

interface Person { key: Keypair; id: string; name: string; look: string }
const person = (name: string, look: string): Person => {
  const key = Keypair.random();
  return { key, id: key.publicKey(), name, look };
};
// Names follow the looks: WOMEN and MEN are the same two groups the site offers.
const WOMEN = [1, 3, 5, 7, 8, 9, 11, 12, 13, 14, 16, 17, 19, 20, 22, 23, 37, 38].map((i) => `f${i}`).concat("you");
const MEN = [24, 0, 2, 4, 6, 10, 15, 18, 21, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36].map((i) => `f${i}`);
const SHE = ["Ada", "Amara", "Bea", "Clara", "Dayo", "Ella", "Gia", "Hana", "Ife", "Ines", "Kemi", "Lena", "Liza",
  "Maya", "Nia", "Nora", "Rosa", "Sade", "Yara"];
const HE = ["Bruno", "Caio", "Chidi", "Efe", "Femi", "Jae", "Jude", "Kofi", "Leo", "Luca", "Miguel", "Ola", "Paolo",
  "Rafa", "Sam", "Teo", "Tobi", "Vic", "Emeka", "Andre", "Marco"];
const fans = [...SHE.map((name, i) => person(name, WOMEN[i])), ...HE.map((name, i) => person(name, MEN[i]))]
  .map((fan, i, all) => all[(i * 7) % all.length]);
const mina = person("Mina", "mina");
const haru = person("Haru", "org2");
const sora = person("Sora", "org3");
const dan = person("Dan", "f15");
const yuna = person("Yuna", "f22");
const riku = person("Riku", "f33");
const juno = person("Juno", "f12");
const organisers = [mina, haru, sora, dan, yuna, riku, juno];
const everyone = [...organisers, ...fans];

const made: string[] = [];
interface Plan {
  title: string; short: string; city: string; art: string; item: number; shipping: number; fee: number; places: number; minimum: number;
}

/** One at a time: orders take the next free number, so two at once would collide. */
let turn: Promise<unknown> = Promise.resolve();
const open = (...args: Parameters<typeof openNow>) => {
  const mine = turn.then(() => openNow(...args));
  turn = mine.catch(() => {});
  return mine;
};
async function openNow(organiser: Person, plan: Plan, joinSeconds: number, shipSeconds: number, lockSeconds = config.windows.lock_deposit) {
  const deadline = (await net.now()) + joinSeconds;
  const { value: id } = await orders.send(organiser.key, "open_order", {
    organiser: organiser.id,
    terms: {
      token: config.tokens.USD,
      items: [{ price: BigInt(plan.item) * ONE, group_shipping: BigInt(plan.shipping) * ONE, max_quantity: plan.places }],
      min_units: plan.minimum,
      join_deadline: BigInt(deadline),
      lock_deposit: BigInt(lockSeconds),
      ship_by: BigInt(deadline + shipSeconds),
      fee_per_unit: BigInt(plan.fee) * ONE,
      max_postage: 5n * ONE,
    },
  });
  await sql`insert into orders (id, organiser, title, city, art, join_deadline, seeded, hidden)
    values (${String(id)}, ${organiser.id}, ${plan.title}, ${plan.city}, ${plan.art}, to_timestamp(${deadline}), true, true)`;
  await sql`insert into order_items (order_id, position, name) values (${String(id)}, 0, ${plan.short})`;
  made.push(String(id));
  log(`${organiser.name} opened order ${id}: ${plan.title}`);
  return { id, deadline };
}

async function join(id: bigint, group: Person[]) {
  await Promise.all(group.map((fan) =>
    orders.send(fan.key, "join", { order_id: id, fan: fan.id, quantities: [1] })));
  const inside = new Set(await orders.read("get_fans", { order_id: id }));
  const rows = group.filter((fan) => inside.has(fan.id)).map((fan) => fan.id);
  await sql`insert into members (order_id, person) select ${String(id)}, unnest(${rows}::text[])`;
  log(`Order ${id}: ${rows.length} fans joined`);
}

async function lockAndPost(organiser: Person, id: bigint, deadline: number, group: Person[]) {
  await net.waitUntil(deadline);
  const amount = await orders.read("deposit_needed_now", { order_id: id });
  await orders.send(organiser.key, "fund_deposit", { order_id: id, from: organiser.id, amount });
  for (let i = 0; i < group.length; i += 20) {
    const parcels = group.slice(i, i + 20).map((fan) => ({
      fan: fan.id,
      hash: createHash("sha256").update(`Test post|TEST-${id}-${i}|${id}|${fan.id}`).digest(),
    }));
    await orders.send(organiser.key, "submit_tracking", { order_id: id, parcels });
  }
  await Promise.all(group.map((fan) => orders.send(fan.key, "confirm_parcel", { order_id: id, fan: fan.id })));
  log(`Order ${id}: deposit locked, ${group.length} parcels posted and confirmed`);
}

async function finish(organiser: Person, plan: Plan, count: number) {
  const group = fans.slice(0, count);
  const { id, deadline } = await open(organiser, { ...plan, places: count, minimum: count }, 100, 30 * DAY);
  await join(id, group);
  await lockAndPost(organiser, id, deadline, group);
  await orders.send(organiser.key, "close_order", { order_id: id });
  log(`Order ${id}: finished`);
}

async function openForReal(organiser: Person, plan: Plan, joined: number, days = 45) {
  const { id } = await open(organiser, plan, days * DAY, 40 * DAY);
  await join(id, fans.slice(0, joined));
}

/** Full, with three quarters of the deposit in it. Backers have 60 days to add the rest. */
async function waitForBackers(organiser: Person, plan: Plan) {
  const { id, deadline } = await open(organiser, plan, 150, 100 * DAY, 60 * DAY);
  await join(id, fans.slice(0, plan.places));
  await net.waitUntil(deadline);
  const needed = await orders.read("deposit_needed_now", { order_id: id });
  await orders.send(organiser.key, "fund_deposit", { order_id: id, from: organiser.id, amount: (needed * 3n) / 4n });
  log(`Order ${id}: waiting for backers`);
}

async function vanish(organiser: Person, plan: Plan) {
  const posted = fans.slice(0, 8);
  const { id, deadline } = await open(organiser, plan, 150, config.windows.lock_deposit + 5);
  await join(id, fans);
  await lockAndPost(organiser, id, deadline, posted);
  log(`Order ${id}: ${organiser.name} is gone. Waiting for the posting date to pass`);
  await net.waitUntil(deadline + config.windows.lock_deposit + 5 + config.windows.default_grace);
  await orders.send(operator, "declare_default", { order_id: id, waiting_fan: fans[8].id });
  while (!(await orders.send(operator, "default_batch", { order_id: id, limit: 20 })).value);
  const paid = (await Promise.all(fans.map((fan) => orders.read("get_fan", { order_id: id, fan: fan.id }))))
    .filter((fan) => fan.refunded > 0n).length;
  const { status } = await orders.read("get_order", { order_id: id });
  log(`Order ${id}: ${paid} fans paid from the deposit, status ${Status[status]}`);
  if (paid !== 32) throw new Error("Expected 32 fans to be paid");
}

/** Adds what is missing and leaves things real visitors already asked for. */
async function listThings() {
  const soon = [
    ["LUMI, 3rd mini album", "Seoul", "album2", "2027-01-16", mina.id, 37],
    ["Star Voyage 2 card box, sealed", "Osaka", "cards2", "2027-01-22", haru.id, 21],
    ["LUMI bear plush", "Seoul", "plush", "2027-02-03", sora.id, 29],
  ] as const;
  const wanted = [
    ["LUMI tour hoodie", "Seoul", "hoodie", 26],
    ["Tidepool light stick", "Seoul", "light", 18],
    ["Tidepool, first album", "Seoul", "album", 14],
  ] as const;
  const want = (kind: string, id: string, count: number) => sql`
    insert into wants (kind, thing_id, person)
    select ${kind}, ${id}, unnest(${fans.slice(-count).map((fan) => fan.id)}::text[])`;
  for (const [title, city, art, opens, organiser, count] of soon) {
    const [found] = await sql`select id from releases where title = ${title} and not hidden and order_id is null`;
    if (found) continue;
    const [row] = await sql`insert into releases (title, city, art, opens_on, organiser)
      values (${title}, ${city}, ${art}, ${opens}, ${organiser}) returning id`;
    await want("release", row.id, count);
  }
  for (const [title, city, art, count] of wanted) {
    const [found] = await sql`select id from wanted where title = ${title} and not hidden and order_id is null`;
    if (found) continue;
    const [row] = await sql`insert into wanted (title, city, art) values (${title}, ${city}, ${art}) returning id`;
    await want("wanted", row.id, count);
  }
  log("Coming up and wanted are listed");
}

const small = { places: 0, minimum: 0 };

await migrate(sql);
const show = async (made: string[] | null) => {
  // Numbers below the first one belong to an earlier contract, so they never show again.
  await sql`update orders set hidden = true where id < ${config.firstOrder ?? 1} or (${made !== null} and seeded)`;
  await sql`update orders set hidden = false where seeded and id >= ${config.firstOrder ?? 1} and (${made === null} or id = any(${made ?? []}::bigint[]))`;
};
if (process.argv.includes("publish")) {
  await show(null);
  log("The new orders are on the site and the old ones are hidden");
  process.exit(0);
}

mkdirSync("_private", { recursive: true, mode: 0o700 });
const saved = readdirSync("_private").filter((file) => file.startsWith("seed-keys-")).sort().at(-1);
const keys = saved ? JSON.parse(readFileSync(`_private/${saved}`, "utf8")) as { name: string; address: string; secret: string }[] : [];
const onSite = new Set((await sql`select address from people where seeded`).map((row) => row.address));
for (const known of everyone) {
  const found = keys.find((entry) => entry.name === known.name && onSite.has(entry.address));
  if (found) Object.assign(known, { key: Keypair.fromSecret(found.secret), id: found.address });
}
const fresh = everyone.filter((p) => !onSite.has(p.id));
writeFileSync(`_private/seed-keys-${new Date().toISOString().replace(/[:.]/g, "-")}.json`,
  JSON.stringify(everyone.map(({ name, key }) => ({ name, address: key.publicKey(), secret: key.secret() })), null, 2),
  { mode: 0o600 });

log(`Creating ${fresh.length} test accounts, using ${everyone.length - fresh.length} again`);
if (fresh.length) {
  const payer = Keypair.random();
  await fund(net, payer.publicKey());
  await net.submit(payer, fresh.map((p) =>
    Operation.createAccount({ destination: p.id, startingBalance: "150" })), "create accounts");
  await sql`insert into people (address, name, look, seeded)
    select a, n, l, true from unnest(${fresh.map((p) => p.id)}::text[], ${fresh.map((p) => p.name)}::text[],
      ${fresh.map((p) => p.look)}::text[]) as t (a, n, l)`;
}
for (let i = 0; i < everyone.length; i += 22) {
  await mint(net, minter, config.tokens.USD, everyone.slice(i, i + 22).map((p) => p.id), 2_000n * ONE);
}
const valid = BigInt((await net.now()) + 365 * DAY);
for (const organiser of organisers) {
  await orders.send(operator, "set_id_flag", { organiser: organiser.id, valid_until: valid }, attestor);
}
await listThings();

const album = { short: "LUMI album", city: "Seoul", art: "album", item: 16, shipping: 4, fee: 2 };
const box = { short: "Star Voyage card box", city: "Osaka", art: "cards", item: 44, shipping: 6, fee: 5 };
const stick = { short: "LUMI light stick", city: "Seoul", art: "light", item: 44, shipping: 6, fee: 4 };
const beasts = { short: "Ember Beasts card box", city: "Tokyo", art: "ember", item: 36, shipping: 5, fee: 4 };
const figure = { short: "Moon Blade figure", city: "Tokyo", art: "moon", item: 55, shipping: 7, fee: 6 };
const season = { short: "Star Voyage card box", city: "Osaka", art: "cards", item: 34, shipping: 6, fee: 4 };
await Promise.all([
  // These two close first, so they lead the list on the first screen.
  (async () => {
    await finish(yuna, { ...beasts, ...small, title: "Ember Beasts card box, first batch" }, 12);
    await openForReal(yuna, { ...beasts, title: "Ember Beasts card box", places: 24, minimum: 12 }, 17, 40);
  })(),
  (async () => {
    await finish(riku, { ...figure, ...small, title: "Moon Blade figure, first batch" }, 8);
    await openForReal(riku, { ...figure, title: "Moon Blade figure", places: 16, minimum: 8 }, 9, 41);
  })(),
  (async () => {
    await finish(juno, { ...season, ...small, title: "Star Voyage card box, autumn set" }, 12);
    await waitForBackers(juno, { ...season, title: "Star Voyage card box, winter set", places: 24, minimum: 12 });
  })(),
  (async () => {
    await finish(mina, { ...album, ...small, title: "LUMI, 1st mini album" }, 20);
    await openForReal(mina, { ...album, title: "LUMI, 2nd mini album", places: 40, minimum: 30 }, 39);
  })(),
  (async () => {
    await finish(haru, { ...box, ...small, title: "Star Voyage starter box" }, 10);
    await openForReal(haru, { ...box, title: "Star Voyage card box, sealed", places: 20, minimum: 12 }, 14);
  })(),
  (async () => {
    await finish(sora, { ...stick, ...small, title: "LUMI light stick, first batch" }, 10);
    await finish(sora, { ...stick, ...small, title: "LUMI light stick, second batch" }, 12);
    await openForReal(sora, { ...stick, item: 34, title: "LUMI light stick", places: 30, minimum: 15 }, 19);
  })(),
  (async () => {
    await finish(dan, { ...album, ...small, short: "Tidepool single", title: "Tidepool, first single" }, 20);
    await vanish(dan, { ...album, short: "Tidepool single", title: "Tidepool, second single", places: 40, minimum: 30 });
  })(),
]);
if (process.argv.includes("--hold")) log("Seed finished. The new orders are hidden until `npm run seed:site -- publish`");
else {
  await show(made);
  log("Seed finished");
}
