import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { fresh } from "@/server/chain";
import { Refused, limit, route } from "@/server/limits";
import { mustBeSignedIn } from "@/server/session";

/** Lets a fan's browser send one report video straight to private storage. */
export const POST = route(async (request) => {
  await limit("videos", 5);
  const person = await mustBeSignedIn();
  return handleUpload({
    request, body: await request.json() as HandleUploadBody,
    onBeforeGenerateToken: async (path) => {
      const match = /^priv\/(\d{1,15})\/report\/[0-9a-f-]{36}\.(mp4|mov|webm)$/.exec(path);
      if (!match || !(await fresh.parts(person, [match[1]]))[0]) throw new Refused("Not allowed.", 403);
      return {
        allowedContentTypes: ["video/mp4", "video/quicktime", "video/webm"],
        maximumSizeInBytes: 50 * 1024 * 1024, addRandomSuffix: false,
      };
    },
  });
});
