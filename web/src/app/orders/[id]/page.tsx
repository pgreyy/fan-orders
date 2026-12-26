import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { savedAddress } from "@/server/address";
import { purseOf } from "@/server/chain";
import { loadOrder, posts } from "@/server/order";
import { getCurrency, viewer } from "@/server/queries";
import { signedIn } from "@/server/session";
import { sql } from "@/server/db";
import { Status, places, placesLeft, usd, quote } from "@/ui/facts";
import { Flat } from "@/ui/Flat";
import { CONTRACT_LINK, Footer } from "@/ui/Footer";
import { price } from "@/ui/money";
import { Steps } from "@/ui/Steps";
import { NotLocked, TheBox } from "@/ui/TheBox";
import { When } from "@/ui/When";
import { Panel } from "./Panel";
import { AskQuestion } from "./AskQuestion";
import { Backers } from "./Backers";

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const order = await loadOrder((await params).id);
  if (!order) return { title: "Order not found" };
  const one = order.facts.items.map((_, i) => (i ? 0 : 1)), left = placesLeft(order.facts);
  const description = `From ${order.city}, run by ${order.organiser.name}. ${price(usd(quote(order.facts, one).total), "USD")}, ${left} of ${places(order.facts)} places left.`;
  return { title: order.title, description, openGraph: { title: order.title, description }, alternates: { canonical: `/orders/${order.id}` } };
}

export default async function OrderPage({ params }: Params) {
  const order = await loadOrder((await params).id);
  if (!order) notFound();
  const { facts, organiser, record, voice } = order;
  const [me, proven, currency, updates, questions] = await Promise.all([
    viewer(), signedIn(), getCurrency(), posts(order.id, ["update"]), posts(order.id, ["question"])]);
  const part = order.fans.find((fan) => fan.address === me?.address) ?? null;
  // The readable number is only for this fan, so it needs the fingerprint and not just the hint.
  const [parcel] = part && proven === me?.address
    ? await sql`select carrier, number from parcels where order_id = ${order.id} and person = ${proven}` : [];
  const now = Math.floor(Date.now() / 1000);
  const [purse, saved] = await Promise.all([me ? purseOf(me.address, currency) : null, me && proven === me.address ? savedAddress(proven) : null]);
  const waiting = order.fans.find((fan) => fan.parcel === 0 && !(fan.postageRequestedAt && !fan.postagePaid))?.address ?? null;
  const [first, ...more] = order.photos, joined = places(facts) - placesLeft(facts);
  return (
    <main className="page">
      <Panel id={order.id} title={order.title} items={order.items} facts={facts} organiser={organiser} voice={voice} part={part} fans={order.fans} backers={order.backers} purse={purse}
          parcel={parcel ? { carrier: parcel.carrier, number: parcel.number } : null} waiting={waiting} serverNow={now}
        receive={me?.receive ?? "USD"} saved={saved} proven={!!me && proven === me.address}>
          <section className="head">
            <div className="pic band portrait"><Flat id={order.art} photo={order.art ? null : first} label={order.title} /></div>
            <div className="title">
              <h1>{order.title}</h1><p>From {order.city}</p>
              {order.link && <a className="linkbtn" href={order.link} target="_blank" rel="noopener nofollow ugc">See it in the shop</a>}
            </div>
            <div className="runs">
              <Link className="person" href={`/u/${organiser.address}`}><Flat id={organiser.look} />
                <span><b>{organiser.name} runs this order</b>{record.finished === 1 ? "1 finished order" : `${record.finished} finished orders`}</span></Link>
              {record.defaulted && <p className="red-line">Took fans&apos; money and disappeared. Can&apos;t run orders any more.</p>}
            </div>
            <div className="joined">
              <p><b>{joined} of {places(facts)} joined</b><span>{now < facts.deadline ? "Closes" : "Closed"} <When at={facts.deadline} /></span></p>
              <div className="bar" aria-hidden="true"><i style={{ width: `${(joined / Math.max(1, places(facts))) * 100}%` }} /></div>
            </div>
            {more.length > 0 && <div className="more-pics">{more.map((url) => <Flat key={url} photo={url} label={`More of ${order.title}`} />)}</div>}
          </section>
          {facts.status === Status.Open && !facts.organiserDeposit && !facts.backerDeposit ? <NotLocked name={organiser.name} voice={voice} />
            : <TheBox facts={facts} name={organiser.name} voice={voice} currency={currency} />}
          <Steps facts={facts} now={now} bare />
          <Backers facts={facts} backers={order.backers} name={organiser.name} currency={currency} now={now} />
          <section className="panel" id="updates"><h2>Updates</h2>
            {updates.length ? updates.map((post) => (
              <article className="post" key={post.id}><Flat id={organiser.look} /><div className="say"><p>{post.body}</p>
                {post.file && <Flat className="photo" photo={post.file} label={`Photo from ${organiser.name}`} />}<small><When at={post.at} /></small></div></article>
            )) : <p>{organiser.name} hasn&apos;t posted anything yet.</p>}
          </section>
          <section className="panel" id="questions"><h2>Questions</h2>
            {questions.map((q) => (
              <div className="qa" key={q.id}>
                <article className="post"><Flat id={q.look} /><div className="say"><small>{q.name}</small><p>{q.body}</p></div></article>
                {q.answer && <article className="post answer"><div className="say"><small>{organiser.name}</small><p>{q.answer}</p></div><Flat id={organiser.look} /></article>}
              </div>
            ))}
            <AskQuestion id={order.id} own={me?.address === organiser.address} name={organiser.name} />
          </section>
          <p className="fine-link"><a href={CONTRACT_LINK} target="_blank" rel="noopener">See it on Stellar</a></p>
      </Panel>
      <Footer />
    </main>
  );
}
