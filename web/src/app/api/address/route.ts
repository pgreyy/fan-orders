import { deleteAddress, saveAddress, savedAddress } from "@/server/address";
import { limit, route } from "@/server/limits";
import { mustBeSignedIn } from "@/server/session";

/** The person's own saved address. Orders they already joined keep the address they were joined with. */
export const GET = route(async () => ({ saved: await savedAddress(await mustBeSignedIn()) }));
export const PUT = route(async (request) => {
  await limit("address", 15);
  const person = await mustBeSignedIn();
  return { saved: await saveAddress(person, await request.json()) };
});
export const DELETE = route(async () => {
  await deleteAddress(await mustBeSignedIn());
});
