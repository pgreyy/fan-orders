import { sql } from "@/server/db";
import { giveTestMoney } from "@/server/keys";
import { Refused, limit, route } from "@/server/limits";
import { mustBeSignedIn } from "@/server/session";
import { isCurrency } from "@/ui/money";

export const maxDuration = 60;

/** Once a day, 500 dollars' worth. */
export const POST = route(async (request) => {
  await limit("faucet", 6);
  const address = await mustBeSignedIn();
  const { currency } = await request.json();
  if (!isCurrency(currency)) throw new Refused("Pick a currency first.");
  const [known] = await sql`select last_at from faucet where person = ${address}`;
  const [row] = await sql`insert into faucet (person) values (${address})
    on conflict (person) do update set last_at = now(), times = faucet.times + 1
      where faucet.last_at < now() - interval '1 day' returning person`;
  if (!row) throw new Refused("You can add test money once a day.", 429);
  try {
    await giveTestMoney(address, currency);
  } catch (error) {
    if (known) await sql`update faucet set last_at = ${known.last_at} where person = ${address}`;
    else await sql`delete from faucet where person = ${address}`;
    throw error;
  }
});
