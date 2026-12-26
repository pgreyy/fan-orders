import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { purseOf } from "@/server/chain";
import { sql } from "@/server/db";
import { loadOrder, posts } from "@/server/order";
import { getCurrency, personAt } from "@/server/queries";
import { unseal } from "@/server/seal";
import { signedIn } from "@/server/session";
import { Status, usd } from "@/ui/facts";
import { Footer } from "@/ui/Footer";
import { price } from "@/ui/money";
import { Steps } from "@/ui/Steps";
import { TheBox } from "@/ui/TheBox";
import { Backers } from "../Backers";
import { ItsMe } from "./ItsMe";
import { Manage, type Row } from "./Manage";

export const metadata: Metadata = { title: "Manage this order", robots: { index: false } };

export default async function ManagePage({ params }: { params: Promise<{ id: string }> }) {
  const order = await loadOrder((await params).id);
  if (!order) notFound();
  const me = await signedIn();
  if (me !== order.organiser.address) return (
    <main className="page"><div className="wide empty">
      <h1>{order.title}</h1><p>Only {order.organiser.name} can open this page.</p><ItsMe />
      <Link className="linkbtn" href={`/orders/${order.id}`}>Back to the order</Link>
    </div><Footer /></main>
  );
  const { facts, fans } = order;
  // Addresses open up once the deposit is locked, and are gone when the order closes.
  const [people, parcels, sealed, questions, reports, currency] = await Promise.all([
    sql`select address, name, look from people where address = any(${fans.map((fan) => fan.address)}::text[])`,
    sql`select person, carrier, number from parcels where order_id = ${order.id}`,
    facts.status === Status.Active || facts.status === Status.Defaulted
      ? sql`select person, sealed from addresses where order_id = ${order.id}` : Promise.resolve([]),
    posts(order.id, ["question"]), posts(order.id, ["report"]), getCurrency()]);
  const purse = facts.status === Status.Open ? await purseOf(me, currency) : null, person = await personAt(me);
  const rows: Row[] = fans.map((fan) => {
    const person = people.find((p) => p.address === fan.address), parcel = parcels.find((p) => p.person === fan.address);
    const box = sealed.find((s) => s.person === fan.address);
    let address: string | null = null;
    try { address = box ? unseal(box.sealed, `${order.id}|${fan.address}`) : null; } catch { /* Left out when it can't be read. */ }
    return {
      fan, name: person?.name ?? "A fan", look: person?.look ?? "you", address,
      items: fan.quantities.flatMap((n, i) => (n ? [`${n} x ${order.items[i]}`] : [])).join(", "),
      parcel: parcel ? { carrier: parcel.carrier, number: parcel.number } : null,
      report: reports.find((r) => r.person === fan.address) ?? null,
    };
  });
  return (
    <main className="page">
      <div className="wide">
        <p><Link href={`/orders/${order.id}`}>{order.title}</Link></p>
        <Manage id={order.id} title={order.title} facts={facts} rows={rows} questions={questions}
          purse={purse} receive={person?.receive ?? "USD"} joined={price(usd(facts.purchase), currency)} serverNow={Math.floor(Date.now() / 1000)}>
          <TheBox facts={facts} name={order.organiser.name} voice={order.voice} currency={currency} />
          <Steps facts={facts} now={Math.floor(Date.now() / 1000)} />
          <Backers facts={facts} backers={order.backers} name={order.organiser.name} currency={currency} now={Math.floor(Date.now() / 1000)} />
        </Manage>
      </div>
      <Footer />
    </main>
  );
}
