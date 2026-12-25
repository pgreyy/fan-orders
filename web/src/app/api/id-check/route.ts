import { fresh, forget } from "@/server/chain";
import { passIdCheck } from "@/server/keys";
import { limit, route } from "@/server/limits";
import { mustBeSignedIn } from "@/server/session";

export const maxDuration = 60;

/** Test version: no documents, the attestor account just sets the flag. */
export const POST = route(async () => {
  await limit("id-check", 5);
  const person = await mustBeSignedIn();
  const { idUntil } = await fresh.record(person);
  if (idUntil < Date.now() / 1000 + 86_400) await passIdCheck(person);
  forget("0", [person]);
});
