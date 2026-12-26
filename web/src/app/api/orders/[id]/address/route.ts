import { fresh } from "@/server/chain";
import { sql } from "@/server/db";
import { saveAddress, savedAddress } from "@/server/address";
import { Refused, limit, orderId, route } from "@/server/limits";
import { seal } from "@/server/seal";
import { mustBeSignedIn } from "@/server/session";
import { Status } from "@/ui/facts";

/** Where to send this parcel: a new address, which is also kept for next time, or the one already saved. Removed again if the person never joins. */
export const POST = route<{ params: Promise<{ id: string }> }>(async (request, { params }) => {
  await limit("address", 15);
  const person = await mustBeSignedIn(), id = orderId((await params).id);
  const body = await request.json();
  const [order] = await fresh.orders([id]);
  const [known] = await sql`select 1 from orders where id = ${id}`;
  if (!known || !order || order.status !== Status.Open) throw new Refused("This order has closed.", 409);
  const to = body.name === undefined ? await savedAddress(person) : await saveAddress(person, body);
  if (!to) throw new Refused("Add your address first.");
  const address = `${to.name}\n${to.address}`;
  await sql`insert into addresses (order_id, person, sealed) values (${id}, ${person}, ${seal(address, `${id}|${person}`)})
    on conflict (order_id, person) do update set sealed = excluded.sealed`;
});
