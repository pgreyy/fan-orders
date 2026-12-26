import Link from "next/link";
import { where, type Listed } from "../landing/cards";
import { Flat } from "./Flat";
import { atLeast, price, type Currency } from "./money";
import { WantButton } from "./WantButton";

/** The card from the landing page, with its stand above the text. */
export function Card({ o, currency, mine }: { o: Listed; currency: Currency; mine: boolean }) {
  return (
    <article className="o tall">
      <div className="pic"><Flat id={o.art} photo={o.photo} empty={o.tab === "want" && !o.photo} /></div>
      <h3>{o.title}</h3><p>{where(o)}</p>
      {o.tab === "open" ? <>
        <div className="price"><b>{price(o.total!, currency)}</b><span>{atLeast(o.least!, o.total!, o.by!, currency)}</span></div>
        <Link className="btn red" href={`/orders/${o.id}`} aria-label={`${o.left ? "Join" : "See the order"}: ${o.title}`}>{o.left ? "Join" : "See the order"}</Link>
      </> : <WantButton tab={o.tab} id={o.id} count={o.wants!} on={mine || !!o.mine} />}
    </article>
  );
}
