import { limit, route } from "@/server/limits";
import { endSession, newChallenge, proveFingerprint } from "@/server/session";
import { personAt } from "@/server/queries";

export const POST = route(async () => {
  await limit("session", 20);
  return newChallenge();
});
export const PUT = route(async (request) => {
  await limit("session", 20);
  const { id, response } = await request.json();
  const address = await proveFingerprint(id, response);
  return { person: await personAt(address), address };
});
export const DELETE = route(async () => endSession());
