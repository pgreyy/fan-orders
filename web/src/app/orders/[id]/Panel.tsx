"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { upload } from "@vercel/blob/client";
import { Say, api, proveItsMe, uploadPhoto } from "@/client/api";
import { act } from "@/client/account";
import { pay } from "@/client/money";
import { useSession } from "@/client/session";
import config from "@/config/testnet.json";
import type { Voice } from "@/server/order";
import { CurrencySelect } from "@/ui/Currency";
import { Do, Problem, refreshOrder, useDoing } from "@/ui/Do";
import {
  Parcel, Status, depositRefund, lapsed, lateRefunds, least, paidIn, placesLeft, quote, shippingOwed, usd, wholeRefund, wholeRefunds, type FanFacts, type OrderFacts,
} from "@/ui/facts";
import { MONEY_WORD, dollarsNote, payDollars, price, usesDollars, type Purse } from "@/ui/money";
import { Share } from "@/ui/Share";
import { When } from "@/ui/When";
import { useNow } from "@/ui/useNow";
import { moment } from "@/ui/when";

interface Props {
  id: string; title: string; items: string[]; facts: OrderFacts; organiser: { address: string; name: string }; voice: Voice;
  part: FanFacts | null; fans: FanFacts[]; purse: Purse | null; parcel: { carrier: string; number: string } | null; waiting: string | null; serverNow: number;
}

export function Panel({ id, title, items, facts: o, organiser, voice, part, fans, purse, parcel, waiting, serverNow }: Props) {
  const { me, currency } = useSession(), on = useDoing();
  const now = useNow(serverNow);
  const free = o.items.map((item, i) => item.max - o.sold[i]);
  const [counts, setCounts] = useState<number[]>(() => part?.quantities ?? o.items.map((_, i) => (i === Math.max(0, free.findIndex((n) => n > 0)) ? 1 : 0)));
  const form = useRef<HTMLDialogElement>(null), report = useRef<HTMLDialogElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  /** On a phone the buttons stay at the bottom of the screen, so the page ends exactly that much higher. */
  useEffect(() => {
    const root = document.documentElement.style, size = new ResizeObserver(() => root.setProperty("--bar", `${bar.current?.offsetHeight ?? 0}px`));
    size.observe(bar.current!);
    return () => { size.disconnect(); root.removeProperty("--bar"); };
  }, []);
  const [name, setName] = useState(""), [address, setAddress] = useState("");
  const [left, setLeft] = useState(0); // what came back when they left, until the page is opened again
  const [reason, setReason] = useState(""), [file, setFile] = useState<File | null>(null);

  const w = config.windows, order_id = BigInt(id);
  const q = quote(o, counts), show = (units: number) => price(usd(units), currency);
  const inDollars = usesDollars(purse, q.total, currency), note = <p className="small">{dollarsNote(currency)}</p>;
  const own = me?.address === organiser.address;
  const full = placesLeft(o) === 0, closed = now >= o.deadline;
  const missed = o.status === Status.Open && closed && (o.units < o.minimum || now >= o.deadline + w.lock_deposit);
  const late = o.status === Status.Active && now >= o.shipBy + w.default_grace && !!waiting;
  const clock = (at: number) => moment(at, now);
  /** Refunds arrive in dollars, so that is the amount they show. */
  const cash = (units: number) => price(usd(units), "USD");
  const about = (units: number) => currency !== "USD" && units > 0 && <p className="small">About {show(units)}. Refunds arrive in dollars.</p>;
  const got = (units: number) => <><p className="good">You got {cash(units)} back</p>{about(units)}
    {currency !== "USD" && units > 0 && <Link className="linkbtn" href="/me">Change it to {MONEY_WORD[currency]}</Link>}</>;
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
  const untilDone = (fn: "refund_batch" | "default_batch", finished: (value: unknown) => boolean) => async (waitingFor: () => void) => {
    for (let i = 0; i < 40; i++) if (finished(await act("orders", fn, { order_id, limit: 10 }, { waiting: waitingFor }))) break;
    await refreshOrder(id);
  };
  const join = async (waitingFor: () => void) => {
    await api(`/api/orders/${id}/address`, "POST", { name, address });
    await pay("join", me!.address, id, q.total, inDollars ? "USD" : currency, { quantities: counts }, { waiting: waitingFor });
    form.current?.close();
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

  /** What is true for this person right now. */
  function next() {
    const mine = me?.address;
    if (part?.refunded && (part.parcel === Parcel.Refunded || part.parcel === Parcel.Lapsed)) return got(part.refunded);
    if (missed || o.status === Status.Refunding) {
      const back = part && part.parcel !== Parcel.Refunded ? wholeRefund(part) : null;
      return <><p>{o.refundReason === 3 ? `${organiser.name} cancelled this order.` : o.units < o.minimum ? "Too few fans joined." : "The deposit wasn't locked in time."}</p>
        <Do on={on} work={untilDone("refund_batch", (status) => Number(status) === Status.Refunded)}>{back === null ? `Refund everyone, ${cash(wholeRefunds(fans))} in all` : `Get ${cash(back)} back`}</Do>
        {about(back ?? wholeRefunds(fans))}{back !== null && less(back, false)}</>;
    }
    if (late || (o.status === Status.Defaulted && (waiting || o.defaultScanning))) {
      const { one, all } = lateRefunds(o, fans, now, w.pay_postage), back = part?.parcel === Parcel.Waiting ? one(part) : null;
      return <><Do on={on} work={async (waitingFor) => {
        if (o.status === Status.Active) await act("orders", "declare_default", { order_id, waiting_fan: waiting }, { waiting: waitingFor });
        await untilDone("default_batch", Boolean)(waitingFor);
      }}>{voice.theyre} late. {back === null ? `Pay everyone back, ${cash(all)} in all` : `Get ${cash(back)} back`}</Do>
        {about(back ?? all)}{back !== null && (lapsed(part!, o.defaultedAt || now, w.pay_postage)
          ? <p className="small">You paid {cash(paidIn(part!))}. You get less because you didn&apos;t pay the postage in time.</p> : less(back))}</>;
    }
    if (own) return <Link className="btn red" href={`/orders/${id}/manage`}>Manage this order</Link>;
    if (!part) {
      const back = left > 0 && got(left);
      if (o.status !== Status.Open || closed) return <>{back}<p className="good">This order has closed.</p></>;
      if (full) return <><button type="button" className="btn red" disabled>Full</button>{back}</>;
      if (!me) return <><a className="btn red" href="/#start" onClick={() => sessionStorage.setItem("kachee-back", `/orders/${id}`)}>Sign up to join</a>
        <p className="small">Test version: play money, and waits of minutes instead of days.</p></>;
      return <><button type="button" className="btn red" disabled={!q.units} onClick={() => form.current?.showModal()}>{inDollars ? payDollars(q.total) : `Join for ${show(q.total)}`}</button>
        {inDollars ? note : <p className="small">Test version: play money, and waits of minutes instead of days.</p>}{back}</>;
    }
    if (o.status === Status.Open) {
      return <><p className="good">You&apos;re in</p>
        {!closed ? <Do on={on} className="btn line" work={async (waitingFor) => { const back = wholeRefund(part); await call("leave", { fan: mine })(waitingFor); setLeft(back); }}>Leave and get {cash(wholeRefund(part))} back</Do>
          : <p>{organiser.name} can lock the deposit until <When at={o.deadline + w.lock_deposit} />.</p>}
        {!closed && about(wholeRefund(part))}</>;
    }
    if (part.parcel === Parcel.Disputed) {
      const from = part.disputedAt + w.resolve, back = part.deliveredAt ? shippingOwed(o, part) : depositRefund(o, part);
      return <><p className="good">We&apos;re looking into it. Your share is frozen.</p>
        {now >= from && <Do on={on} work={call("timeout_dispute", { fan: mine }, from)}>{back ? `Get ${cash(back)} back` : "Close the report"}</Do>}
        {now >= from && about(back)}
        {now >= from && (part.deliveredAt ? <p className="small">You paid {cash(paidIn(part))}. It was marked as delivered, so {organiser.name} keeps the rest.</p> : less(back))}</>;
    }
    if (part.parcel === Parcel.Posted) {
      const from = part.trackedAt + w.dispute_from, never = part.trackedAt + w.undelivered_refund;
      return <>
        {parcel ? <p className="good">{parcel.carrier}<br />{parcel.number}</p>
          : <Do on={on} className="linkbtn" work={() => proveItsMe()}>Show the courier and number</Do>}
        <Do on={on} money work={call("confirm_parcel", { fan: mine })}>It arrived</Do>
        {now >= never ? <Do on={on} className="linkbtn" work={call("refund_undelivered", { fan: mine }, never)}>It never came. Get {cash(depositRefund(o, part))} back</Do>
          : now >= from ? <button type="button" className="linkbtn" onClick={() => report.current?.showModal()}>Something&apos;s wrong</button>
          : <p>You can report a problem from <When at={from} /></p>}
        {now >= never && about(depositRefund(o, part))}
        {now >= never && less(depositRefund(o, part))}
      </>;
    }
    if (part.parcel === Parcel.Completed) return <p className="good">Your parcel arrived</p>;
    // Waiting for the parcel.
    const postageInDollars = usesDollars(purse, part.postage, currency);
    const vote = o.extension.shipBy > 0 && !o.extension.granted && !part.approvedExtension;
    return <>
      {part.postageRequestedAt > 0 && !part.postagePaid
        ? lapsed(part, now, w.pay_postage)
          ? <p>The time for that has passed.</p>
          : <><Do on={on} money={!postageInDollars} work={async (waitingFor) => { await pay("postage", mine!, id, part.postage, postageInDollars ? "USD" : currency, {}, { waiting: waitingFor }); await refreshOrder(id); }}>{postageInDollars ? payDollars(part.postage) : `Pay ${show(part.postage)} postage`}</Do>
            {postageInDollars && note}
            <p>Pay before <When at={part.postageRequestedAt + w.pay_postage} /></p></>
        : <p className="good">You&apos;re in</p>}
      {vote && <><p>{organiser.name} asks for more time, until <When at={o.extension.shipBy} />.</p>
        <Do on={on} className="btn quiet" work={call("approve_extension", { fan: mine })}>Give {voice.their === "their" ? "them" : voice.their === "his" ? "him" : "her"} more time</Do>
        <p className="small">Short test times. In the real design it&apos;s up to 30 days.</p></>}
    </>;
  }

  const step = (i: number, by: number) => setCounts(counts.map((n, k) => (k === i ? Math.max(0, Math.min(free[i], n + by)) : n)));
  const choosing = !part && !own && o.status === Status.Open && !closed && !full;
  /** One price and at most one button: on a phone they share a line. */
  const joining = o.status === Status.Open && !closed;
  const more = o.items.length > 1 || o.items[0].max > 1;
  return (
    <aside className="right">
      <div className="card buy">
        <div className="total"><b>{show(q.total)}</b><div className="payin">Pay in<CurrencySelect /></div></div>
        {choosing && more && o.items.map((item, i) => (
          <div className="stepper" key={i}><span>{o.items.length > 1 ? <>{items[i]}<small>{show(item.price)}</small></> : "How many"}</span>
            <button type="button" onClick={() => step(i, -1)} disabled={!counts[i]} aria-label={`One less ${items[i]}`}>−</button>
            <b aria-live="polite">{counts[i]}</b>
            <button type="button" onClick={() => step(i, 1)} disabled={counts[i] >= free[i]} aria-label={`One more ${items[i]}`}>+</button></div>
        ))}
        <dl>
          <div><dt>{counts.filter(Boolean).length > 1 ? "Items" : "Item"}</dt><dd>{show(q.goods)}</dd></div>
          <div><dt>Group shipping</dt><dd>{show(q.shipping)}</dd></div>
          <div><dt>{organiser.name}&apos;s fee</dt><dd>{show(q.fee)}</dd></div>
          <div><dt>Kachee&apos;s 2%</dt><dd>{show(q.appFee)}</dd></div>
          <div><dt>Home postage, paid later</dt><dd>at most {show(o.maxPostage)}</dd></div>
        </dl>
        {(o.status === Status.Open || (o.status === Status.Active && o.unsettled > 0)) &&
          <><p className="back">At least {cash(least(o, counts))} back if {voice.they} {voice.vanishes}</p>{about(least(o, counts))}</>}
        <div ref={bar} className={joining ? "next slim" : "next"}><b className="bar-price">{show(q.total)}</b>{next()}<Problem on={on} /></div>
        <Share path={`/orders/${id}`} title={title} className="linkbtn" />
      </div>

      <dialog ref={form} className="card" aria-label="Where should it go?">
        <h2>Where should it go?</h2>
        <p>Use a made-up address. This is a test.</p>
        <label>Name<input className="field" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" /></label>
        <label>Address<textarea className="field" rows={3} maxLength={400} value={address} onChange={(e) => setAddress(e.target.value)} autoComplete="off" /></label>
        <Do on={on} money={!inDollars} disabled={!name.trim() || address.trim().length < 5} work={join}>{inDollars ? payDollars(q.total) : `Join for ${show(q.total)}`}</Do>
        {inDollars && note}
        <Problem on={on} />
        <button type="button" className="linkbtn" onClick={() => form.current?.close()}>Not now</button>
      </dialog>
      <dialog ref={report} className="card" aria-label="Something's wrong">
        <h2>Something&apos;s wrong</h2>
        <label>What happened?<textarea className="field" rows={3} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} /></label>
        <label>Photo or video<input className="field" type="file" accept="image/jpeg,image/png,image/webp,image/heic,video/mp4,video/quicktime,video/webm" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></label>
        {part && <p>The lowest you could get back is {cash(shippingOwed(o, part))}, if we decide the parcel was fine. If we agree with you, you get at least {cash(depositRefund(o, part))}.</p>}
        {part && <p>If nobody decides in time, you get {part.deliveredAt ? `${cash(shippingOwed(o, part))} back, because it was marked as delivered` : `at least ${cash(depositRefund(o, part))} back, unless it gets marked as delivered first`}.</p>}
        {part && about(depositRefund(o, part))}
        {part && less(depositRefund(o, part))}
        <Do on={on} disabled={!reason.trim()} work={sendReport}>Send the report</Do>
        <Problem on={on} />
        <button type="button" className="linkbtn" onClick={() => report.current?.close()}>Not now</button>
      </dialog>
    </aside>
  );
}
