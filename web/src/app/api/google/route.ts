import { enterWithGoogle } from "@/server/google";
import { Refused, limit, route } from "@/server/limits";
import { personAt } from "@/server/queries";
import { startSession } from "@/server/session";

export const maxDuration = 60;

/** Logs in with Google. The address comes from the checked token, never from the browser. */
export const POST = route(async (request) => {
  await limit("google", 20);
  const token = /^Bearer (\S{20,4000})$/.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!token) throw new Refused("Log in with Google again.", 401);
  const address = await enterWithGoogle(token);
  await startSession(address);
  return { person: await personAt(address), address };
});
