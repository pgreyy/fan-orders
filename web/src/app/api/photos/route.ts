import { fresh } from "@/server/chain";
import { Refused, limit, orderId, route } from "@/server/limits";
import { photoUrl, savePhoto } from "@/server/photos";
import { mustBeSignedIn } from "@/server/session";

export const POST = route(async (request) => {
  await limit("photos", 20);
  const person = await mustBeSignedIn();
  const form = await request.formData();
  const kind = form.get("kind");
  let folder = "pub";
  if (kind !== "public") {
    const id = orderId(form.get("order"));
    const [order] = await fresh.orders([id]);
    const allowed = kind === "report" ? (await fresh.parts(person, [id]))[0] !== null
      : (kind === "receipt" || kind === "box") && order?.organiser === person;
    if (!allowed) throw new Refused("Not allowed.", 403);
    folder = `priv/${id}/${kind}`;
  }
  const saved = await savePhoto(form.get("file"), folder);
  return { ...saved, url: photoUrl(saved.path) };
});
