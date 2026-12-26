import Link from "next/link";
import { Status, backing, canFinish, earnings, usd, vanished, type BackerFacts, type OrderFacts } from "@/ui/facts";
import { Flat } from "@/ui/Flat";
import { price, type Currency } from "@/ui/money";
import { When } from "@/ui/When";

export interface BackerRow extends BackerFacts { name: string; look: string }

/** How it went for one backer. Money that arrived is in dollars. */
export function outcome(o: OrderFacts, backer: BackerFacts, currency: Currency): { text: string; bad?: boolean } {
  const cash = (units: number) => price(usd(units), "USD"), show = (units: number) => price(usd(units), currency);
  if (o.status === Status.Refunded) return { text: `Got all ${cash(backer.paid)} back` };
  if (o.status === Status.Closed) return backer.paid >= backer.amount
    ? { text: `Got ${cash(backer.paid)} back, ${cash(backer.paid - backer.amount)} earned` }
    : { text: backer.paid ? `Lost ${cash(backer.amount - backer.paid)}, got ${cash(backer.paid)} back` : `Lost all ${cash(backer.amount)}`, bad: true };
  if (vanished(o)) return { text: "Paid last, with what's left of the deposit", bad: true };
  if (o.status === Status.Refunding) return { text: "Gets it all back" };
  if (canFinish(o)) return { text: "Paid as soon as the order is finished" };
  return { text: `Earns ${show(earnings(o, backer.amount))} if every parcel arrives` };
}

/** Who put money into the deposit, and what is still needed. */
export function Backers({ facts: o, backers, name, currency, now }: { facts: OrderFacts; backers: BackerRow[]; name: string; currency: Currency; now: number }) {
  const room = backing(o, backers, now), show = (units: number) => price(usd(units), currency);
  if (!backers.length && !room) return null;
  return (
    <section className="panel" id="backers"><h2>Backers</h2>
      <p>Backers put money into {name}&apos;s deposit and share part of {name}&apos;s fee. If {name} vanishes, they can lose everything they put in.</p>
      {room && <p className="lead">Backers can still add {show(room.most)}, until <When at={o.lockUntil} />.</p>}
      {backers.map((backer) => { const { text, bad } = outcome(o, backer, currency); return (
        <Link className="person" key={backer.address} href={`/u/${backer.address}`}><Flat id={backer.look} />
          <span><b>{backer.name} put in {show(backer.amount)}</b><span className={bad ? "bad" : undefined}>{text}</span></span></Link>); })}
    </section>
  );
}
