import { Address, rpc, xdr } from "@stellar/stellar-sdk";
import config from "@/config/testnet.json";
import { sql } from "@/server/db";
import { giveTestMoney } from "@/server/keys";
import { isGoogleAccount } from "@/server/google";
import { Refused, limit, route, text } from "@/server/limits";
import { ACCOUNT_WASM } from "@/server/passkey";
import { personAt } from "@/server/queries";
import { mustBeSignedIn, signedIn } from "@/server/session";
import { isLook } from "@/ui/flat";
import { isCurrency } from "@/ui/money";

export const maxDuration = 60;

/** A Google user's account, or one that exists on the chain and runs the code we expect. */
async function isOurKindOfAccount(address: string) {
  if (address.startsWith("G")) return isGoogleAccount(address);
  const server = new rpc.Server(config.rpcUrl);
  const { entries } = await server.getLedgerEntries(xdr.LedgerKey.contractData(new xdr.LedgerKeyContractData({
    contract: new Address(address).toScAddress(), key: xdr.ScVal.scvLedgerKeyContractInstance(),
    durability: xdr.ContractDataDurability.persistent,
  })));
  const value = entries[0]?.val;
  if (value?.type !== "contractData" || value.contractData.val.type !== "scvContractInstance") return false;
  const { executable } = value.contractData.val.instance;
  return executable.type === "contractExecutableWasm" && Buffer.from(executable.wasmHash.toBytes()).toString("hex") === ACCOUNT_WASM;
}

export const GET = route(async () => {
  const address = await signedIn();
  if (!address) return { person: null, unseen: 0, mine: [] };
  const [person, [{ unseen }], mine] = await Promise.all([
    personAt(address),
    sql`select count(*)::int as unseen from news where person = ${address} and not seen
      and not exists (select 1 from orders o where o.hidden and o.id::text = split_part(split_part(news.href, '/', 3), '#', 1) and news.href like '/orders/%')`,
    sql`select kind, thing_id from wants where person = ${address}`,
  ]);
  return { person, unseen, mine: mine.map((row) => (row.kind === "release" ? "soon" : "want") + row.thing_id) };
});

/** Right after sign-up. Also gives the first test money, once per account. */
export const POST = route(async (request) => {
  await limit("sign-up", 10);
  const address = await mustBeSignedIn();
  const body = await request.json();
  const name = text(body.name, 14);
  if (!isLook(body.look) || !isCurrency(body.currency)) throw new Refused("Check what you typed and try again.");
  if (!(await isOurKindOfAccount(address))) throw new Refused("Your stand isn't ready yet. Try again.", 409);
  await sql`insert into people (address, name, look, currency) values (${address}, ${name}, ${body.look}, ${body.currency})
    on conflict (address) do update set name = excluded.name, look = excluded.look, currency = excluded.currency`;
  // The welcome money comes once per account and doesn't use up the day's "Add test money".
  const [first] = await sql`insert into faucet (person, last_at) values (${address}, 'epoch') on conflict do nothing returning person`;
  if (first) {
    try {
      await giveTestMoney(address, body.currency);
    } catch (error) {
      await sql`delete from faucet where person = ${address}`;
      throw error;
    }
  }
  return { person: await personAt(address) };
});

export const PUT = route(async (request) => {
  const address = await mustBeSignedIn();
  const body = await request.json();
  if (isCurrency(body.currency)) await sql`update people set currency = ${body.currency} where address = ${address}`;
  if (isCurrency(body.receive)) await sql`update people set receive = ${body.receive} where address = ${address}`;
  if (body.name !== undefined || body.look !== undefined) {
    if (!isLook(body.look)) throw new Refused("Check what you typed and try again.");
    await sql`update people set name = ${text(body.name, 14)}, look = ${body.look} where address = ${address}`;
  }
  return { person: await personAt(address) };
});
