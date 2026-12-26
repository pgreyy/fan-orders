"use client";
import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";
import { upload } from "@vercel/blob/client";
import { Say, api, proveItsMe, uploadPhoto } from "@/client/api";
import { act, type Hints } from "@/client/account";
import { changesItself, collect, leave, pay, type Got } from "@/client/money";
import { useSession } from "@/client/session";
import config from "@/config/testnet.json";
import type { Saved } from "@/server/address";
import type { Voice } from "@/server/order";
import { CurrencySelect } from "@/ui/Currency";
import { Do, Problem, refreshOrder, useDoing } from "@/ui/Do";
import {
  Parcel, Status, backerPart, backing, canFinish, depositRefund, lapsed, lateRefunds, least, missed, paidIn, placesLeft, quote, shippingOwed, usd, wholeRefund, wholeRefunds,
  type BackerFacts, type FanFacts, type OrderFacts,
} from "@/ui/facts";
import { MONEY_WORD, arrives, atLeast, dollarsNote, inCurrency, payDollars, price, usesDollars, type Currency, type Purse } from "@/ui/money";
import { Share } from "@/ui/Share";
import { When } from "@/ui/When";
import { useNow } from "@/ui/useNow";
import { moment } from "@/ui/when";
import { Back } from "./Back";

interface Props {
  id: string; title: string; items: string[]; facts: OrderFacts; organiser: { address: string; name: string }; voice: Voice;
  part: FanFacts | null; fans: FanFacts[]; backers: BackerFacts[]; purse: Purse | null; parcel: { carrier: string; number: string } | null; waiting: string | null; serverNow: number;
  /** What refunds are changed to. */
  receive: Currency;
  /** Their own saved address, only when they proved who they are. */
  saved: Saved | null; proven: boolean; children: ReactNode;
}
/** The button for what comes next, one short line with it, and what goes above and below. Phones keep the button and the line in the bar. */
interface Next { top?: ReactNode; main?: ReactNode; line?: ReactNode; after?: ReactNode }
const TEST = "Test version: play money, minutes instead of days.";
const short = ({ address }: Saved) => { const line = address.replace(/\s*\n\s*/g, ", "); return line.length > 34 ? `${line.slice(0, 32).trimEnd()}…` : line; };

export function Panel({ id, title, items, facts: o, organiser, voice, part, fans, backers, purse, parcel, waiting, serverNow, receive, saved, proven, children }: Props) {
  const { me, currency, say } = useSession(), on = useDoing();
  const now = useNow(serverNow);
  const free = o.items.map((item, i) => item.max - o.sold[i]);
  const [counts, setCounts] = useState<number[]>(() => part?.quantities ?? o.items.map((_, i) => (i === Math.max(0, free.findIndex((n) => n > 0)) ? 1 : 0)));
  const form = useRef<HTMLDialogElement>(null), report = useRef<HTMLDialogElement>(null), stakes = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState(""), [address, setAddress] = useState("");
  const [known, setKnown] = useState(saved), [asking, setAsking] = useState(false), [editing, setEditing] = useState(false);
  const [paid, setPaid] = useState<Got | null>(null); // what just came back, until the page is opened again
  const [reason, setReason] = useState(""), [file, setFile] = useState<File | null>(null);

  const w = config.windows, order_id = BigInt(id);
  const q = quote(o, counts), sure = least(o, counts), show = (units: number) => price(usd(units), currency);
  const inDollars = usesDollars(purse, q.total, currency), note = <p className="small">{dollarsNote(currency)}</p>;
  const joinWords = inDollars ? payDollars(q.total) : `Join for ${show(q.total)}`;
  const own = me?.address === organiser.address;
  const full = placesLeft(o) === 0, closed = now >= o.deadline;
  const over = missed(o, now), room = own ? null : backing(o, backers, now, me?.address), stake = backers.find((backer) => backer.address === me?.address);
  const late = o.status === Status.Active && now >= o.shipBy + w.default_grace && !!waiting;
  const clock = (at: number) => moment(at, now);
  /** Refunds arrive in dollars. */
  const cash = (units: number) => price(usd(units), "USD");
  /** What a refund button says: the money that really arrives. */
  const itself = changesItself(me?.address, receive);
  const gets = (units: number) => (itself ? arrives(Number(inCurrency(BigInt(units), receive)), receive) : cash(units));
  const about = (units: number) => units > 0 && (itself ? <p className="small">That&apos;s {cash(units)}, changed for you.</p>
    : currency !== "USD" && <p className="small">About {show(units)}. Refunds arrive in dollars.</p>);
  /** One line under a refund that is smaller than what this fan paid. */
  const less = (amount: number, fromDeposit = true) => {
    if (!part || cash(amount) === cash(paidIn(part))) return null;
    const why = [
      ...(fromDeposit && o.depositLeft < o.waitingPurchase ? [`${voice.their} deposit doesn't cover it all`] : []),
      ...(part.shippingReceived ? [`${cash(part.shippingReceived)} of shipping already came back to you`] : []),
      ...(fromDeposit && part.postageReleased ? ["the postage is already spent"] : [])];
    return <p className="small">You paid {cash(paidIn(part))}.{why.length > 0 && ` You get less because ${why.join(" and ")}.`}</p>;
  };

  const call = (fn: string, args: object, at?: number) => async (waitingFor: () => void) => {
    await act("orders", fn, { order_id, ...args }, { waiting: waitingFor, at: at ? clock(at) : undefined });
    await refreshOrder(id);
  };
  /** Collects a refund, changes it when they asked for that, and says at the top of the page what arrived. */
  const refund = (work: (hints: Hints) => Promise<unknown>, at?: number) => arrive((hints) => collect(me?.address ?? "", receive, hints, work), at);
  const arrive = (work: (hints: Hints) => Promise<Got>, at?: number) => async (waitingFor: () => void) => {
    const done = await work({ waiting: waitingFor, at: at ? clock(at) : undefined });
    await refreshOrder(id);
    if (!done.dollars) return;
    setPaid(done);
    scrollTo({ top: 0, behavior: "smooth" });
  };
  const untilDone = async (fn: "refund_batch" | "default_batch", finished: (value: unknown) => boolean, hints: Hints) => {
    for (let i = 0; i < 40; i++) if (finished(await act("orders", fn, { order_id, limit: 10 }, hints))) break;
  };
  const openForm = async () => {
    form.current?.showModal();
    if (known || proven || asking) return;
    setAsking(true);
    try { setKnown((await api<{ saved: Saved | null }>("/api/address")).saved); } catch { /* Then they type it. */ }
    setAsking(false);
  };
  const edit = () => { setName(known?.name ?? ""); setAddress(known?.address ?? ""); setEditing(true); };
  const typing = editing || !known;
  const join = async (waitingFor: () => void) => {
    await api(`/api/orders/${id}/address`, "POST", typing ? { name, address } : {});
    if (typing) { setKnown({ name: name.trim(), address: address.trim() }); setEditing(false); }
    await pay("join", me!.address, id, q.total, inDollars ? "USD" : currency, { quantities: counts }, { waiting: waitingFor });
    form.current?.close();
    setPaid(null);
    say("You're in");
    await refreshOrder(id);
  };
  const sendReport = async (waitingFor: () => void) => {
    let path: string | undefined;
    if (file?.type.startsWith("video/")) {
      if (file.size > 50 * 1024 * 1024) throw new Say("Use a video of up to 50 MB.");
      await proveItsMe();
      const kind = file.type === "video/quicktime" ? "mov" : file.type === "video/webm" ? "webm" : "mp4";
      path = (await upload(`priv/${id}/report/${crypto.randomUUID()}.${kind}`, file, { access: "private", handleUploadUrl: "/api/videos" })).pathname;
    } else if (file) path = (await uploadPhoto(file, "report", id)).path;
    await api(`/api/orders/${id}/report`, "POST", { reason, file: path });
    await call("open_dispute", { fan: me!.address }, part!.trackedAt + w.dispute_from)(waitingFor);
    report.current?.close();
  };

  const backIt = (className = "btn red") => me ? <button type="button" className={className} onClick={() => stakes.current?.showModal()}>Back this order</button>
    : <a className={className} href="/#start" onClick={() => sessionStorage.setItem("kachee-back", `/orders/${id}`)}>Sign up to back it</a>;
  /** What is true for this person right now. */
  function next(): Next {
    const mine = me?.address;
    if (stake && !own && canFinish(o)) {
      const back = backerPart(o, backers, stake.address);
      return {
        top: <p className="good">You put {cash(stake.amount)} into the deposit</p>,
        main: <Do on={on} work={refund((hints) => act("orders", "close_order", { order_id }, hints))}>{back ? `Finish the order and get ${gets(back)} back` : "Finish the order"}</Do>,
        line: about(back),
      };
    }
    if (part?.refunded && (part.parcel === Parcel.Refunded || part.parcel === Parcel.Lapsed)) return {};
    if (over || o.status === Status.Refunding) {
      const back = part && part.parcel !== Parcel.Refunded ? wholeRefund(part) : stake ? stake.amount : null, all = wholeRefunds(fans);
      return {
        top: <p>{o.refundReason === 3 ? `${organiser.name} cancelled this order.` : o.units < o.minimum ? "Too few fans joined." : "The deposit wasn't locked in time."}</p>,
        main: <Do on={on} work={refund((hints) => untilDone("refund_batch", (status) => Number(status) === Status.Refunded, hints))}>{back === null ? `Refund everyone, ${cash(all)} in all` : `Get ${gets(back)} back`}</Do>,
        line: back === null ? currency !== "USD" && <p className="small">About {show(all)}. Refunds arrive in dollars.</p> : about(back),
        after: part && back !== null && less(back, false),
      };
    }
    if (late || (o.status === Status.Defaulted && (waiting || o.defaultScanning))) {
      const { one, all } = lateRefunds(o, fans, now, w.pay_postage), back = part?.parcel === Parcel.Waiting ? one(part) : null;
      return {
        main: <Do on={on} work={refund(async (hints) => {
          if (o.status === Status.Active) await act("orders", "declare_default", { order_id, waiting_fan: waiting }, hints);
          await untilDone("default_batch", Boolean, hints);
        })}>{voice.theyre} late. {back === null ? `Pay everyone back, ${cash(all)} in all` : `Get ${gets(back)} back`}</Do>,
        line: back === null ? currency !== "USD" && <p className="small">About {show(all)}. Refunds arrive in dollars.</p> : about(back),
        after: back !== null && (lapsed(part!, o.defaultedAt || now, w.pay_postage)
          ? <p className="small">You paid {cash(paidIn(part!))}. You get less because you didn&apos;t pay the postage in time.</p> : less(back)),
      };
    }
    if (own) return { main: <Link className="btn red" href={`/orders/${id}/manage`}>Manage this order</Link> };
    if (!part && stake) return {
      top: <p className="good">You put {cash(stake.amount)} into the deposit</p>,
      main: room && backIt(),
      line: <p>{o.status === Status.Open ? <>If the deposit isn&apos;t complete by <When at={o.lockUntil} />, it can be sent back.</>
        : o.status === Status.Active ? "You're paid when the order is finished." : "This order has closed."}</p>,
    };
    if (!part && room) return {
      main: backIt(),
      line: <p className="small">If {organiser.name} vanishes, you can lose everything you put in.</p>,
    };
    if (!part) {
      if (o.status !== Status.Open || closed) return { line: <p className="good">This order has closed.</p> };
      if (full) return { main: <button type="button" className="btn red" disabled>Full</button> };
      const test = <p className="small">{TEST}</p>;
      if (!me) return { main: <a className="btn red" href="/#start" onClick={() => sessionStorage.setItem("kachee-back", `/orders/${id}`)}>Sign up to join</a>, line: test };
      return { main: <button type="button" className="btn red" disabled={!q.units} onClick={openForm}>{joinWords}</button>, line: inDollars ? note : test };
    }
    if (o.status === Status.Open) {
      const back = wholeRefund(part);
      return {
        top: <p className="good">You&apos;re in</p>,
        main: !closed && <Do on={on} className="btn line" work={arrive((hints) => leave(mine!, receive, id, back, hints))}>Leave and get {gets(back)} back</Do>,
        line: closed ? <p>{organiser.name} can lock the deposit until <When at={o.lockUntil} />.</p> : about(back),
        after: room && backIt("btn quiet"),
      };
    }
    if (part.parcel === Parcel.Disputed) {
      const from = part.disputedAt + w.resolve, back = part.deliveredAt ? shippingOwed(o, part) : depositRefund(o, part);
      const status = <p className="good">We&apos;re looking into it. Your share is frozen.</p>;
      if (now < from) return { line: status };
      return {
        top: status,
        main: <Do on={on} work={refund((hints) => act("orders", "timeout_dispute", { order_id, fan: mine }, hints), from)}>{back ? `Get ${gets(back)} back` : "Close the report"}</Do>,
        line: about(back),
        after: part.deliveredAt ? <p className="small">You paid {cash(paidIn(part))}. It was marked as delivered, so {organiser.name} keeps the rest.</p> : less(back),
      };
    }
    if (part.parcel === Parcel.Posted) {
      const from = part.trackedAt + w.dispute_from, never = part.trackedAt + w.undelivered_refund, back = depositRefund(o, part);
      return {
        top: parcel ? <p className="good">{parcel.carrier}<br />{parcel.number}</p>
          : <Do on={on} className="linkbtn" work={() => proveItsMe()}>Show the courier and number</Do>,
        main: <Do on={on} work={call("confirm_parcel", { fan: mine })}>It arrived</Do>,
        after: now >= never ? <><Do on={on} className="linkbtn" work={refund((hints) => act("orders", "refund_undelivered", { order_id, fan: mine }, hints), never)}>It never came. Get {gets(back)} back</Do>{about(back)}{less(back)}</>
          : now >= from ? <button type="button" className="linkbtn" onClick={() => report.current?.showModal()}>Something&apos;s wrong</button>
          : <p>You can report a problem from <When at={from} /></p>,
      };
    }
    if (part.parcel === Parcel.Completed) return { line: <p className="good">Your parcel arrived</p> };
    // Waiting for the parcel.
    const postageInDollars = usesDollars(purse, part.postage, currency);
    const owes = part.postageRequestedAt > 0 && !part.postagePaid, gone = owes && lapsed(part, now, w.pay_postage);
    const before = <p>Pay before <When at={part.postageRequestedAt + w.pay_postage} /></p>;
    const vote = o.extension.shipBy > 0 && !o.extension.granted && !part.approvedExtension && <><p>{organiser.name} asks for more time, until <When at={o.extension.shipBy} />.</p>
      <Do on={on} className="btn quiet" work={call("approve_extension", { fan: mine })}>Give {voice.their === "their" ? "them" : voice.their === "his" ? "him" : "her"} more time</Do>
      <p className="small">Short test times. In the real design it&apos;s up to 30 days.</p></>;
    if (owes && !gone) return {
      main: <Do on={on} work={async (waitingFor) => { await pay("postage", mine!, id, part.postage, postageInDollars ? "USD" : currency, {}, { waiting: waitingFor }); await refreshOrder(id); }}>{postageInDollars ? payDollars(part.postage) : `Pay ${show(part.postage)} postage`}</Do>,
      line: postageInDollars ? note : before, after: <>{postageInDollars && before}{vote}</>,
    };
    return { line: gone ? <p>The time for that has passed.</p> : <p className="good">You&apos;re in</p>, after: vote };
  }

  const step = (i: number, by: number) => setCounts(counts.map((n, k) => (k === i ? Math.max(0, Math.min(free[i], n + by)) : n)));
  const choosing = !part && !own && o.status === Status.Open && !closed && !full;
  const view = next(), forBackers = !part && !!room;
  /** What came back: just now, or earlier according to the order. The link only shows while there are dollars to change. */
  const back = paid ?? (part?.refunded && (part.parcel === Parcel.Refunded || part.parcel === Parcel.Lapsed) ? { dollars: part.refunded } as Got : null);
  const to = receive !== "USD" ? receive : currency;
  // The page can read the order again between the refund and the change, so nothing is said until both are done.
  const notice = back && !paid && on.doing ? <div className="got" role="status"><p>{on.doing}</p></div> : back && <div className="got" role="status">
    <p className="good">You got {back.change ? arrives(back.change.amount, back.change.code) : cash(back.dollars)} back</p>
    {back.change ? <p>That&apos;s {cash(back.dollars)}, changed to {MONEY_WORD[back.change.code]}.</p>
      : to !== "USD" && (paid || (purse?.dollars ?? 0) >= 1e5) && <>{back.failed ? <p>It couldn&apos;t be changed to {MONEY_WORD[to]}, so it&apos;s in dollars.</p> : <p>About {price(usd(back.dollars), to)}. Refunds arrive in dollars.</p>}
        <Link href="/me">Change it to {MONEY_WORD[to]}</Link></>}
  </div>;
  const more = o.items.length > 1 || o.items[0].max > 1;
  return (<>
    {notice}
    <div className="wide one"><div className="left">{children}</div>
    <aside className="right">
      <div className="card buy">
        <div className="total"><b>{show(forBackers ? room.most : q.total)}</b><div className="payin">Pay in<CurrencySelect /></div></div>
        {forBackers && <p>still needed from backers</p>}
        {choosing && more && o.items.map((item, i) => (
          <div className="stepper" key={i}><span>{o.items.length > 1 ? <>{items[i]}<small>{show(item.price)}</small></> : "How many"}</span>
            <button type="button" onClick={() => step(i, -1)} disabled={!counts[i]} aria-label={`One less ${items[i]}`}>−</button>
            <b aria-live="polite">{counts[i]}</b>
            <button type="button" onClick={() => step(i, 1)} disabled={counts[i] >= free[i]} aria-label={`One more ${items[i]}`}>+</button></div>
        ))}
        {forBackers ? <dl>
          <div><dt>The whole deposit</dt><dd>{show(room.deposit)}</dd></div>
          <div><dt>{organiser.name} put in</dt><dd>{show(o.organiserDeposit)}</dd></div>
          <div><dt>Backers put in</dt><dd>{show(o.backerDeposit)}</dd></div>
          <div><dt>Closes to backers</dt><dd><When at={o.lockUntil} /></dd></div>
        </dl> : <dl>
          <div><dt>{counts.filter(Boolean).length > 1 ? "Items" : "Item"}</dt><dd>{show(q.goods)}</dd></div>
          <div><dt>Group shipping</dt><dd>{show(q.shipping)}</dd></div>
          <div><dt>{organiser.name}&apos;s fee</dt><dd>{show(q.fee)}</dd></div>
          <div><dt>Kachee&apos;s 2%</dt><dd>{show(q.appFee)}</dd></div>
          <div><dt>Home postage, paid later</dt><dd>at most {show(o.maxPostage)}</dd></div>
        </dl>}
        {!forBackers && (o.status === Status.Open || (o.status === Status.Active && o.unsettled > 0)) &&
          <><p className="back">{atLeast(usd(sure), usd(q.total), organiser.name, currency)}{sure < q.total && ` if ${voice.they} ${voice.vanishes}`}</p>
            {sure >= q.total && <p className="small">Home postage already passed on to {organiser.name} isn&apos;t included.</p>}</>}
        <div className="next">{view.top}<div className="in-card">{view.main}{view.line}</div>{view.after}<Problem on={on} /></div>
        <Share path={`/orders/${id}`} title={title} className="linkbtn" />
      </div>

      {me && room && <Back form={stakes} id={id} facts={o} name={organiser.name} room={room} purse={purse} />}
      <dialog ref={form} className="card" aria-label="Where should it go?">
        <h2>Where should it go?</h2>
        {asking ? <p>Looking for your saved address</p> : typing ? <>
          <p>Use a made-up address. This is a test.</p>
          <label>Name<input className="field" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" /></label>
          <label>Address<textarea className="field" rows={3} maxLength={400} value={address} onChange={(e) => setAddress(e.target.value)} autoComplete="off" /></label>
          <p className="small">We save it to your account for next time. Only you can see it there.</p>
        </> : <p>Sending to <b>{known!.name}</b>, {short(known!)} <button type="button" className="textlink" onClick={edit}>Edit address</button></p>}
        <Do on={on} disabled={asking || (typing && (!name.trim() || address.trim().length < 5))} work={join}>{joinWords}</Do>
        {inDollars ? note : <p className="small">{TEST}</p>}
        <Problem on={on} />
        <button type="button" className="linkbtn" onClick={() => form.current?.close()}>Not now</button>
      </dialog>
      <dialog ref={report} className="card" aria-label="Something's wrong">
        <h2>Something&apos;s wrong</h2>
        <label>What happened?<textarea className="field" rows={3} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} /></label>
        <label>Photo or video<input className="field" type="file" accept="image/jpeg,image/png,image/webp,image/heic,video/mp4,video/quicktime,video/webm" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></label>
        {part && <p>The lowest you could get back is {cash(shippingOwed(o, part))}, if we decide the parcel was fine. If we agree with you, you get at least {cash(depositRefund(o, part))}.</p>}
        {part && <p>If nobody decides in time, you get {part.deliveredAt ? `${cash(shippingOwed(o, part))} back, because it was marked as delivered` : `at least ${cash(depositRefund(o, part))} back, unless it gets marked as delivered first`}.</p>}
        {part && currency !== "USD" && <p className="small">About {show(depositRefund(o, part))}. Refunds arrive in dollars.</p>}
        {part && less(depositRefund(o, part))}
        <Do on={on} disabled={!reason.trim()} work={sendReport}>Send the report</Do>
        <Problem on={on} />
        <button type="button" className="linkbtn" onClick={() => report.current?.close()}>Not now</button>
      </dialog>
    </aside>
    </div>
    {(view.main || view.line) && <div className="paybar"><b>{show(forBackers ? room.most : q.total)}</b>{view.main}{on.error ? <p className="problem">{on.error}</p> : view.line}</div>}
  </>);
}
