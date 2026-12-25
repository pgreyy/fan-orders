import { limit, orderId, route } from "@/server/limits";
import { sync } from "@/server/sync";

/** Reads the order from the contract again. It changes nothing that the chain doesn't already say. */
export const POST = route<{ params: Promise<{ id: string }> }>(async (_, { params }) => {
  await limit("sync", 40);
  await sync(orderId((await params).id));
});
