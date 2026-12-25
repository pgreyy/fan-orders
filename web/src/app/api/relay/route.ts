import { Refused, limit, route } from "@/server/limits";
import { relay } from "@/server/relay";
import { startSession } from "@/server/session";

export const maxDuration = 60;

/** Answers in the shape the Smart Account Kit expects from a relayer. */
export const POST = route(async (request) => {
  try {
    await limit("relay", 30);
    const { data, deployed } = await relay(await request.json().catch(() => null));
    // A brand new account, made from the passkey this browser just created.
    if (deployed) await startSession(deployed).catch(console.error);
    return { success: true, data };
  } catch (error) {
    if (!(error instanceof Refused)) console.error(error);
    const { status, message } = error instanceof Refused ? error : { status: 502, message: "relay" };
    return Response.json({ success: false, error: message }, { status });
  }
});
