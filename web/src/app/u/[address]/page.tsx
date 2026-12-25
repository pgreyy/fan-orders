import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getOrders, getRecord } from "@/server/chain";
import { sql } from "@/server/db";
import { getCurrency, listed, personAt } from "@/server/queries";
import { Status, depositBpsFor, usd } from "@/ui/facts";
import { Flat } from "@/ui/Flat";
import { Footer } from "@/ui/Footer";
import { round } from "@/ui/money";
import { month } from "@/ui/when";
import { MiniCard } from "@/ui/MiniCard";

type Params = { params: Promise<{ address: string }> };
const find = async (params: Params["params"]) => {
  const { address } = await params;
  return /^[CG][A-Z2-7]{55}$/.test(address) ? personAt(address) : null;
};
export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const person = await find(params);
  return person ? { title: person.name, alternates: { canonical: `/u/${person.address}` } } : { title: "Not found" };
}

export default async function Profile({ params }: Params) {
  const person = await find(params);
  if (!person) notFound();
  const [record, currency, rows] = await Promise.all([getRecord(person.address), getCurrency(), sql`
    select o.*, i.name as short from orders o left join order_items i on i.order_id = o.id and i.position = 0
    where o.organiser = ${person.address} order by o.id desc`]);
  const facts = await getOrders(rows.map((row) => String(row.id)));
  const list = rows.flatMap((row) => { const o = facts.get(String(row.id)); return o ? [{ card: listed(row, o), facts: o }] : []; });
  const runs = list.length > 0 || record.idUntil > 0;
  return (
    <main className="page">
      <div className="wide profile">
        <div className="pic band portrait"><Flat id={person.look} label={person.name} /></div>
        <div className="title"><h1>{person.name}</h1><p>On Kachee since {month(person.since)}</p></div>
        <div className="facts">
          {record.defaulted && <p className="red-line">Took fans&apos; money and disappeared. Can&apos;t run orders any more.</p>}
          {runs && <dl className="numbers">
            <div><dt>Finished orders</dt><dd>{record.finished}</dd></div>
            <div><dt>Biggest finished order</dt><dd>{record.largest ? round(usd(record.largest), currency) : "None yet"}</dd></div>
            {!record.defaulted && <><div><dt>Deposit they lock now</dt><dd>{depositBpsFor(record.finished) / 100}%</dd></div>
              <div><dt>Can run at once</dt><dd>{round(usd(record.cap), currency)}</dd></div></>}
          </dl>}
        </div>
        {list.length > 0 && <section className="all"><h2>Orders</h2><div className="grid mini">
          {list.map(({ card, facts: o }) => <MiniCard key={card.id} o={card} line={LINE(o.status, o.units, card.of!)} bad={o.status === Status.Defaulted} />)}</div></section>}
      </div>
      <Footer />
    </main>
  );
}
const LINE = (status: number, units: number, of: number) => status === Status.Open ? `${units} of ${of} joined`
  : status === Status.Active ? "On the way" : status === Status.Closed ? "Everyone has theirs" : status === Status.Defaulted ? "Paid from the deposit" : "Refunded in full";
