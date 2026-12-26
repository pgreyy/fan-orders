import type { Metadata } from "next";
import Link from "next/link";
import config from "@/config/testnet.json";
import { balanceOf, fresh, getOrders } from "@/server/chain";
import { sql } from "@/server/db";
import { getCurrency, listed, viewer } from "@/server/queries";
import { signedIn } from "@/server/session";
import { Parcel, Status, lapsed, missed, usd, vanished, type FanFacts, type OrderFacts } from "@/ui/facts";
import { Flat } from "@/ui/Flat";
import { Footer } from "@/ui/Footer";
import { MiniCard } from "@/ui/MiniCard";
import { CURRENCIES, price, type Currency } from "@/ui/money";
import { When } from "@/ui/When";
import { ItsMe } from "../orders/[id]/manage/ItsMe";
import { savedAddress } from "@/server/address";
import { Address } from "./Address";
import { SeenNews } from "./SeenNews";
import { Mine } from "./Mine";
import { outcome } from "../orders/[id]/Backers";

export const metadata: Metadata = { title: "My orders", robots: { index: false } };

type Group = "needs" | "way" | "done";
const w = config.windows;

/** Where an order belongs for a fan, and the line that says why. */
function forFan(o: OrderFacts, fan: FanFacts, now: number, currency: Parameters<typeof price>[1]): [Group, string] {
  if (fan.parcel === Parcel.Refunded || fan.parcel === Parcel.Lapsed) return ["done", `You got ${price(usd(fan.refunded), "USD")} back${currency === "USD" ? "" : `, about ${price(usd(fan.refunded), currency)}`}`];
  if (fan.parcel === Parcel.Completed) return ["done", "It arrived"];
  if (fan.parcel === Parcel.Posted) return ["needs", "Posted. Did it arrive?"];
  if (fan.parcel === Parcel.Disputed) return ["way", "We're looking into it"];
  if (o.status === Status.Active && fan.postageRequestedAt && !fan.postagePaid && !lapsed(fan, now, w.pay_postage)) return ["needs", `Pay ${price(usd(fan.postage), currency)} postage`];
  if (o.status === Status.Active && o.extension.shipBy && !o.extension.granted && !fan.approvedExtension) return ["needs", "They ask for more time"];
  if (o.status === Status.Active && now >= o.shipBy + w.default_grace) return ["needs", "Late. You can be paid from the deposit"];
  if (o.status === Status.Refunding || missed(o, now)) return ["needs", "You can get your money back"];
  return ["way", o.status === Status.Open ? (now < o.deadline ? "You're in" : "Waiting for the deposit") : "Being bought and sent"];
}
function forOrganiser(o: OrderFacts, now: number): [Group, string] {
  if (o.status === Status.Closed && !vanished(o)) return ["done", "Finished"];
  if (vanished(o) || o.status === Status.Refunded) return ["done", o.status === Status.Refunded ? "Refunded in full" : "Paid from the deposit"];
  if (o.status === Status.Open) return now < o.deadline ? ["way", `${o.units} joined so far`]
    : !missed(o, now) ? ["needs", "Lock the deposit"] : ["done", "Closed without a deposit"];
  return ["needs", o.unsettled ? "Your next step is waiting" : "Finish and get your deposit back"];
}

export default async function MePage() {
  const [me, proven, currency] = await Promise.all([viewer(), signedIn(), getCurrency()]);
  if (!me) return (
    <main className="page"><div className="wide empty"><Flat id="you" /><h1>My orders</h1><p>Make your stand first. It takes a name, then Google or your fingerprint, face or screen lock.</p>
      <a className="btn red" href="/#start">Sign up</a><p className="small">Test version: play money</p></div><Footer /></main>
  );
  const [rows, held, news, releases, [faucet], address, backed] = await Promise.all([
    sql`select o.*, i.name as short, o.organiser = ${me.address} as mine from orders o
      left join order_items i on i.order_id = o.id and i.position = 0
      where not o.hidden and (o.organiser = ${me.address} or exists (select 1 from members m where m.order_id = o.id and m.person = ${me.address})) order by o.id desc limit 100`,
    Promise.all((Object.keys(CURRENCIES) as Currency[]).map(async (code) => ({ code, amount: await balanceOf(me.address, code) }))),
    proven === me.address ? sql`select id, body, href, seen, extract(epoch from created_at)::int as at from news where person = ${me.address}
      and not exists (select 1 from orders o where o.hidden and o.id::text = split_part(split_part(news.href, '/', 3), '#', 1) and news.href like '/orders/%') order by created_at desc limit 30` : null,
    sql`select id, title, art, photos, extract(epoch from opens_on)::int as opens from releases where organiser = ${me.address} and order_id is null and not hidden`,
    sql`select last_at > now() - interval '1 day' as today from faucet where person = ${me.address}`,
    proven === me.address ? savedAddress(proven) : null,
    sql`select o.*, i.name as short from orders o join backers b on b.order_id = o.id and b.person = ${me.address}
      left join order_items i on i.order_id = o.id and i.position = 0 where not o.hidden order by o.id desc limit 100`,
  ]);
  const ids = rows.map((row) => String(row.id)), now = Math.floor(Date.now() / 1000), backedIds = backed.map((row) => String(row.id));
  const [facts, parts, backedFacts, stakes] = await Promise.all([
    getOrders(ids), fresh.parts(me.address, ids), getOrders(backedIds), fresh.backers(backedIds)]);
  const backing = backed.flatMap((row, i) => {
    const o = backedFacts.get(backedIds[i]), stake = stakes[i].find((backer) => backer.address === me.address);
    return o && stake ? [{ row, o, stake, ...outcome(o, stake, currency) }] : [];
  });
  const groups: Record<Group, { row: (typeof rows)[number]; o: OrderFacts; line: string }[]> = { needs: [], way: [], done: [] };
  rows.forEach((row, i) => {
    const o = facts.get(ids[i]), part = parts[i];
    if (!o || (!row.mine && !part)) return;
    const [group, line] = row.mine ? forOrganiser(o, now) : forFan(o, part!, now, currency);
    groups[group].push({ row, o, line });
  });
  const due = releases.filter((row) => row.opens <= now);
  const none = !rows.length && !due.length && !backing.length;
  return (
    <main className="page">
      <div className="wide mine-page">
        <Mine name={me.name} look={me.look} held={held} receive={me.receive} faucetUsed={!!faucet?.today} />
        <div className="col">
          <h1>My orders</h1>
          {none ? <div className="panel empty"><h2>You haven&apos;t joined anything yet.</h2><Link className="btn red" href="/orders">See what&apos;s open</Link></div>
            : ([["needs", "Needs you"], ["way", "On the way"], ["done", "Finished"]] as const).map(([group, title]) => {
              const soon = group === "needs" ? due : [];
              return (groups[group].length > 0 || soon.length > 0) && (
                <section key={group}><h2>{title}</h2><div className="grid mini">
                  {soon.map((row) => <MiniCard key={`r${row.id}`} o={{ id: String(row.id), title: row.title, art: row.art, photo: null }} line="It's time to open it" href={`/start?release=${row.id}`} />)}
                  {groups[group].map(({ row, o, line }) => <MiniCard key={o.id} o={listed(row, o)} line={line} href={row.mine ? `/orders/${o.id}/manage` : undefined} />)}</div></section>);
            })}
          {backing.length > 0 && <section id="backing"><h2>Orders you back</h2><div className="grid mini">
            {backing.map(({ row, o, stake, text, bad }) => <MiniCard key={o.id} o={listed(row, o)} bad={bad} line={<>You put in {price(usd(stake.amount), currency)}. {text}</>} href={`/orders/${o.id}#backers`} />)}</div></section>}
          <section id="address"><h2>Your address</h2>
            {proven === me.address ? <Address saved={address} />
              : <div className="panel"><p>Your address opens once you confirm it&apos;s you.</p><ItsMe /></div>}
          </section>
          <section id="news"><h2>News</h2>
            {news === null ? <div className="panel"><p>Your news opens once you confirm it&apos;s you.</p><ItsMe /></div>
              : news.length ? <><SeenNews /><ul className="news">{news.map((item) => <li key={item.id} className={item.seen ? "" : "new"}><Link href={item.href}>{item.body}</Link><small><When at={item.at} /></small></li>)}</ul></>
              : <p>Nothing new.</p>}
          </section>
        </div>
      </div>
      <Footer />
    </main>
  );
}
