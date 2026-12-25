import type { Metadata } from "next";
import config from "@/config/testnet.json";
import { getRecord } from "@/server/chain";
import { sql } from "@/server/db";
import { photoUrl } from "@/server/photos";
import { viewer } from "@/server/queries";
import { isArt } from "@/ui/flat";
import { Footer } from "@/ui/Footer";
import { StartForm } from "./StartForm";

export const metadata: Metadata = { title: "Start an order", description: "Run an order for other fans. You set the item, the price and your fee.", alternates: { canonical: "/start" } };

export default async function Start({ searchParams }: { searchParams: Promise<{ wanted?: string; release?: string }> }) {
  const { wanted, release } = await searchParams, me = await viewer();
  const number = (value?: string) => (value && /^\d{1,15}$/.test(value) ? value : null);
  const [thing] = number(wanted) ? await sql`select id, title, city, art from wanted where id = ${wanted!} and not hidden and order_id is null` : [];
  const [soon] = !thing && me && number(release)
    ? await sql`select id, title, city, art, draft from releases where id = ${release!} and organiser = ${me.address} and order_id is null` : [];
  const from = thing ?? soon;
  const record = me ? await getRecord(me.address) : null;
  return (
    <main className="page">
      <div className="wide">
        <h1>Start an order</h1>
        <StartForm record={record} lockDeposit={config.windows.lock_deposit}
          from={from ? { title: from.title, city: from.city, art: isArt(from.art) ? from.art : null, wanted: thing ? String(thing.id) : null, release: soon ? String(soon.id) : null } : null}
          draft={soon?.draft ? { ...soon.draft, photos: soon.draft.photos.map((path: string) => ({ path, url: photoUrl(path), sha256: "" })) } : null} />
      </div>
      <Footer />
    </main>
  );
}
