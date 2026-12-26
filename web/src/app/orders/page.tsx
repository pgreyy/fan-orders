import type { Metadata } from "next";
import Link from "next/link";
import { HEAD, type Tab } from "@/landing/cards";
import { comingUp, getCurrency, openOrders, viewer, waitingForBackers, wantedThings } from "@/server/queries";
import { Card } from "@/ui/Card";
import { Flat } from "@/ui/Flat";
import { usd } from "@/ui/facts";
import { Footer } from "@/ui/Footer";
import { MiniCard } from "@/ui/MiniCard";
import { price } from "@/ui/money";
import { When } from "@/ui/When";
import { AskForIt } from "./AskForIt";
import { Filters } from "./Filters";

export const metadata: Metadata = { title: "Orders", description: HEAD.open, alternates: { canonical: "/orders" } };
type Search = Promise<{ tab?: string; q?: string; n?: string }>;

export default async function Orders({ searchParams }: { searchParams: Search }) {
  const search = await searchParams;
  const tab: Tab = search.tab === "soon" || search.tab === "want" ? search.tab : "open";
  const q = String(search.q ?? "").slice(0, 60), most = Math.min(480, Math.max(24, Number(search.n) || 24));
  const [me, currency] = await Promise.all([viewer(), getCurrency()]);
  const { list, more } = tab === "open" ? await openOrders(q, most)
    : tab === "soon" ? await comingUp(q, most, me?.address) : await wantedThings(q, most, me?.address);
  const waiting = tab === "open" && !q ? await waitingForBackers() : [];
  const query = q ? `&q=${encodeURIComponent(q)}` : "";
  return (
    <main className="page">
      <div className="wide">
        <h1>{HEAD[tab]}</h1>
        <Filters tab={tab} q={q} />
        {list.length || (tab === "want" && !q) ? (
          <div className="grid">
            {tab === "want" && !q && (
              <article className="o tall ask-card"><div className="pic"><Flat id="parcel" empty /></div>
                <h3>Something missing?</h3><p>Say what it is, and fans can ask for it with you.</p><div className="act"><AskForIt /></div></article>
            )}
            {list.map((o) => <Card key={o.tab + o.id} o={o} currency={currency} mine={!!o.mine} />)}
          </div>
        ) : q ? (
          <div className="empty"><Flat id="parcel" empty /><h2>Nobody is running this yet. Want it?</h2><AskForIt title={q} /></div>
        ) : (
          <div className="empty"><Flat id="you" /><h2>Nothing is open right now. See what&apos;s coming up.</h2><Link className="btn red" href="/orders?tab=soon">Coming up</Link></div>
        )}
        {more && <Link className="btn quiet more" scroll={false} href={`/orders?tab=${tab}${query}&n=${most + 24}`}>Load more</Link>}
        {waiting.length > 0 && <section className="all"><h2>Waiting for backers</h2>
          <p>These are full. Put money into the deposit and share the organiser&apos;s fee. If the organiser vanishes, you can lose everything you put in.</p>
          <div className="grid mini">{waiting.map(({ card, most: room, until }) => (
            <MiniCard key={card.id} o={card} line={<>{price(usd(room), currency)} still needed, until <When at={until} /></>} />))}</div></section>}
      </div>
      <Footer />
    </main>
  );
}
