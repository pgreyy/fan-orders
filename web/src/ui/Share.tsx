"use client";
import { useSession } from "../client/session";

export function Share({ path, title, className = "btn" }: { path: string; title: string; className?: string }) {
  const { say } = useSession();
  const share = async () => {
    const url = new URL(path, location.origin).href;
    if (navigator.share) { await navigator.share({ title, url }).catch(() => {}); return; }
    await navigator.clipboard.writeText(url).then(() => say("Link copied"), () => say(url));
  };
  return <button type="button" className={className} onClick={share}>Share</button>;
}
