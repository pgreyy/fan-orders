import { limit, route } from "@/server/limits";
import { personAt } from "@/server/queries";

/** Name and look are public: fans and organisers see them on every order. */
export const GET = route(async (request) => {
  await limit("people", 60);
  const address = new URL(request.url).searchParams.get("address") ?? "";
  const person = /^[CG][A-Z2-7]{55}$/.test(address) ? await personAt(address) : null;
  return { person: person && { address: person.address, name: person.name, look: person.look } };
});
