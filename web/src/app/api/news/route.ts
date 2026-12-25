import { sql } from "@/server/db";
import { route } from "@/server/limits";
import { mustBeSignedIn } from "@/server/session";

/** Everything has been read. */
export const POST = route(async () => {
  await sql`update news set seen = true where person = ${await mustBeSignedIn()} and not seen`;
});
