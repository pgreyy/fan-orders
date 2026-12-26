"use client";
import { useState, type ReactNode } from "react";
import { act } from "@/client/account";
import { api } from "@/client/api";
import { changesItself, collect, pay } from "@/client/money";
import { useSession } from "@/client/session";
import config from "@/config/testnet.json";
import type { Post } from "@/server/order";
import { CurrencySelect } from "@/ui/Currency";
import { Do, Problem, refreshOrder, useDoing } from "@/ui/Do";
import { Parcel, Status, cancelCost, depositBack, depositNeeded, lapsed, missed, places, usd, vanished, wholeRefunds, type FanFacts, type OrderFacts } from "@/ui/facts";
import { Flat } from "@/ui/Flat";
import { RATES, arrives, dollarsNote, inCurrency, payDollars, price, round, usesDollars, type Currency, type Purse } from "@/ui/money";
import { PhotoField, type Photo } from "@/ui/PhotoField";
import { Share } from "@/ui/Share";
import { When } from "@/ui/When";
import { useNow } from "@/ui/useNow";

export interface Row {
  fan: FanFacts; name: string; look: string; items: string; address: string | null;
  parcel: { carrier: string; number: string } | null; report: Post | null;
}
const STATE = ["Waiting", "Posted", "Reported", "Arrived", "Refunded", "Postage not paid"];
const bytes = (hex: string) => new Uint8Array(hex.match(/../g)!.map((pair) => parseInt(pair, 16)));
const groups = <T,>(list: T[], size: number) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

export function Manage({ id, title, facts: o, rows, questions, joined, purse, receive, serverNow, children }: {
  id: string; title: string; facts: OrderFacts; rows: Row[]; questions: Post[]; joined: string; purse: Purse | null; receive: Currency; serverNow: number; children: ReactNode;
}) {
  const { me, currency, say } = useSession(), on = useDoing(), w = config.windows, order_id = BigInt(id);
  const now = useNow(serverNow);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const max = usd(o.maxPostage) * RATES[currency];
  const [amount, setAmount] = useState(""), [each, setEach] = useState<Record<string, string>>({}), [perFan, setPerFan] = useState(false);
  const [posted, setPosted] = useState<Record<string, { carrier: string; number: string }>>({});
  const [update, setUpdate] = useState(""), [updatePhoto, setUpdatePhoto] = useState<Photo[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({}), [minutes, setMinutes] = useState(30);
  const show = (units: number) => price(usd(units), currency), cash = (units: number) => price(usd(units), "USD");
  const about = (units: number) => currency !== "USD" && units > 0 && <p className="small">About {show(units)}. Refunds arrive in dollars.</p>;

  const send = (fn: string, args: object = {}) => async (waiting: () => void) => {
    const result = await act("orders", fn, { order_id, ...args }, { waiting });
    await refreshOrder(id);
    return result;
  };
  const proof = (kind: "receipt" | "box") => async (waiting: () => void) => {
    const [photo] = photos;
    if ((kind === "box" ? o.boxPhoto : o.receipt) !== photo.sha256) {
      await act("orders", kind === "box" ? "record_box_photo" : "record_receipt", { order_id, hash: bytes(photo.sha256) }, { waiting });
    }
    await api(`/api/orders/${id}/proof`, "POST", { path: photo.path });
    setPhotos([]);
  };

  const waiting = rows.filter(({ fan }) => fan.parcel === Parcel.Waiting);
  const unasked = waiting.filter(({ fan }) => !fan.postageRequestedAt);
  const paid = waiting.filter(({ fan }) => fan.postagePaid && !fan.postageReleased);
  const toPost = waiting.filter(({ fan }) => fan.postageReleased);
  const owing = waiting.filter(({ fan }) => fan.postageRequestedAt && !fan.postagePaid);
  const gone = owing.filter(({ fan }) => lapsed(fan, now, w.pay_postage));
  const deposit = depositNeeded(o.purchase, o.depositBps), owed = deposit - o.organiserDeposit - o.backerDeposit;
  const inDollars = usesDollars(purse, owed, currency);
  /** What they can lock now so that backers can add the rest. */
  const mostly = deposit - Math.floor(deposit / 4) - o.organiserDeposit, room = deposit - o.organiserDeposit - mostly - o.backerDeposit;

  const units = (text: string) => Math.min(o.maxPostage, Math.round((Number(text.replace(",", ".")) / RATES[currency]) * 1e7));
  const askPostage = async (waitingFor: () => void) => {
    const requests = unasked.map(({ fan }) => ({ fan: fan.address, amount: BigInt(units(perFan ? each[fan.address] ?? "" : amount)) }));
    for (const group of groups(requests, 20)) await act("orders", "request_postage", { order_id, requests: group }, { waiting: waitingFor });
    await refreshOrder(id);
  };
  const amountsOk = unasked.every(({ fan }) => { const n = units(perFan ? each[fan.address] ?? "" : amount); return Number.isFinite(n) && n > 0; });
  const submitTracking = async (waitingFor: () => void) => {
    const list = toPost.slice(0, 20).map(({ fan }) => ({
      fan: fan.address, carrier: posted[fan.address].carrier.normalize("NFC").trim(), number: posted[fan.address].number.normalize("NFC").trim() }));
    const parcels = await Promise.all(list.map(async ({ fan, carrier, number }) => ({
      fan, hash: new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${carrier}|${number}|${id}|${fan}`))) })));
    await act("orders", "submit_tracking", { order_id, parcels }, { waiting: waitingFor });
    await api(`/api/orders/${id}/parcels`, "POST", { list });
  };

  function next() {
    if (vanished(o)) return <p className="lead">Took fans&apos; money and disappeared. Can&apos;t run orders any more.</p>;
    if (o.status === Status.Closed) return <p className="lead">This order is finished. Your deposit is back with you.</p>;
    if (o.status === Status.Refunding || o.status === Status.Refunded) return <><p className="lead">Everyone gets their whole payment back.</p>
      {o.status === Status.Refunding && <Do on={on} work={async (waitingFor) => {
        for (let i = 0; i < 40; i++) if (Number(await act("orders", "refund_batch", { order_id, limit: 10 }, { waiting: waitingFor })) === Status.Refunded) break;
        await refreshOrder(id);
      }}>Refund everyone, {cash(wholeRefunds(rows.map(({ fan }) => fan)))} in all</Do>}
      {o.status === Status.Refunding && about(wholeRefunds(rows.map(({ fan }) => fan)))}</>;
    if (o.status === Status.Open) {
      if (now < o.deadline) return <><p className="lead">{o.units} of {places(o)} joined. Closes <When at={o.deadline} />.</p><Share path={`/orders/${id}`} title={title} className="btn red" /></>;
      const until = o.lockUntil;
      if (missed(o, now)) return <p className="lead">{o.units < o.minimum ? "Too few fans joined." : "The time for that has passed."} Everyone can get their whole payment back.</p>;
      return <><p className="lead">Lock the deposit before <When at={until} />. Then {joined} is yours to buy with.</p><CurrencySelect />
        <Do on={on} money={!inDollars} work={async (waitingFor) => { await pay("deposit", me!.address, id, owed, inDollars ? "USD" : currency, {}, { waiting: waitingFor }); await refreshOrder(id); }}>{inDollars ? payDollars(owed) : `Lock ${round(usd(owed), currency)}`}</Do>
        {inDollars && <p className="small">{dollarsNote(currency)}</p>}
        {mostly > 0 && room > 0 && <><Do on={on} className="btn quiet" work={async (waitingFor) => { await pay("deposit", me!.address, id, mostly, usesDollars(purse, mostly, currency) ? "USD" : currency, {}, { waiting: waitingFor }); await refreshOrder(id); }}>Lock {round(usd(mostly), currency)} and let backers add {round(usd(room), currency)}</Do>
          <p className="small">Backers share 60% of your fee, scaled by their part of the deposit. If they don&apos;t add the rest in time, you can add it yourself.</p></>}
        {!mostly && room > 0 && <Share path={`/orders/${id}`} title={title} className="linkbtn" />}</>;
    }
    if (!o.unsettled) { const itself = changesItself(me?.address, receive); return <><p className="lead">Every parcel is settled.</p><Do on={on} work={async (waitingFor) => {
        const done = await collect(me!.address, receive, { waiting: waitingFor }, (hints) => act("orders", "close_order", { order_id }, hints));
        if (done.failed) say("Your deposit is back, in dollars. It couldn't be changed.");
        await refreshOrder(id);
      }}>Finish and get {itself ? arrives(Number(inCurrency(BigInt(depositBack(o)), receive)), receive) : cash(depositBack(o))} back</Do>
      {itself ? <p className="small">That&apos;s {cash(depositBack(o))}, changed for you.</p> : about(depositBack(o))}
      {cash(depositBack(o)) !== cash(o.organiserDeposit) && depositBack(o) < o.organiserDeposit && <p className="small">You put in {cash(o.organiserDeposit)}. The rest went to fans who got their money back.</p>}</>; }
    if (!o.receipt) return <><p className="lead">You have {joined} to buy with.</p><PhotoField label="Add the receipt" photos={photos} onChange={setPhotos} kind="receipt" order={id} />
      {photos.length > 0 && <Do on={on} work={proof("receipt")}>Save the receipt</Do>}</>;
    if (!o.boxConfirmed) return <><p className="lead">The box is here</p><PhotoField label="Add a photo of the box" photos={photos} onChange={setPhotos} kind="box" order={id} />
      {photos.length > 0 && <Do on={on} work={proof("box")}>The box is here</Do>}<p className="small">Confirmed automatically in this test version</p></>;
    if (toPost.length) return <><p className="lead">Add the courier and number for each parcel.</p>
      <div className="fields">{toPost.map(({ fan, name, address }) => (
        <fieldset key={fan.address}><legend>{name}</legend>{address && <p className="where">{address}</p>}
          <label>Courier<input className="field" maxLength={40} value={posted[fan.address]?.carrier ?? ""} onChange={(e) => setPosted({ ...posted, [fan.address]: { number: posted[fan.address]?.number ?? "", carrier: e.target.value } })} /></label>
          <label>Number<input className="field" maxLength={60} value={posted[fan.address]?.number ?? ""} onChange={(e) => setPosted({ ...posted, [fan.address]: { carrier: posted[fan.address]?.carrier ?? "", number: e.target.value } })} /></label></fieldset>))}</div>
      <Do on={on} disabled={!toPost.every(({ fan }) => posted[fan.address]?.carrier.trim() && posted[fan.address]?.number.trim())} work={submitTracking}>They&apos;re posted</Do></>;
    if (paid.length) return <><p className="lead">{paid.length === 1 ? "1 fan has" : `${paid.length} fans have`} paid postage.</p>
      <Do on={on} money work={send("release_postage", { fans: paid.slice(0, 10).map(({ fan }) => fan.address) })}>Get the postage for {Math.min(10, paid.length)}</Do></>;
    if (unasked.length) return <><p className="lead">Ask for postage. At most {show(o.maxPostage)} each.</p>
      <label className="check"><input type="checkbox" checked={perFan} onChange={(e) => setPerFan(e.target.checked)} />A different amount for each fan</label>
      {perFan ? <div className="fields">{unasked.map(({ fan, name, address }) => <fieldset key={fan.address}><legend>{name}</legend>{address && <p className="where">{address}</p>}
        <label>Postage<input className="field" inputMode="decimal" value={each[fan.address] ?? ""} onChange={(e) => setEach({ ...each, [fan.address]: e.target.value })} /></label></fieldset>)}</div>
        : <label>Postage for everyone<input className="field" inputMode="decimal" placeholder={`At most ${max.toFixed(2)}`} value={amount} onChange={(e) => setAmount(e.target.value)} /></label>}
      <CurrencySelect /><Do on={on} disabled={!amountsOk} work={askPostage}>Ask for postage</Do></>;
    if (gone.length) return <><p className="lead">{gone.length === 1 ? "1 fan" : `${gone.length} fans`} didn&apos;t pay postage in time.</p>
      <Do on={on} work={async (waitingFor) => { for (const { fan } of gone) await act("orders", "lapse_parcel", { order_id, fan: fan.address }, { waiting: waitingFor }); await refreshOrder(id); }}>Go on without them</Do></>;
    if (owing.length) return <p className="lead">Waiting for {owing.length === 1 ? "1 fan" : `${owing.length} fans`} to pay postage.</p>;
    return <p className="lead">Waiting for {o.unsettled === 1 ? "1 fan" : `${o.unsettled} fans`} to say it arrived.</p>;
  }

  const running = o.status === Status.Active;
  return (
    <div className="manage">
      <section className="card next-action"><h1>{o.status === Status.Open ? title : "What's next"}</h1>{next()}<Problem on={on} /></section>
      <div className="col">{children}</div>
      <section className="panel fans"><h2>Fans</h2>
        {rows.length ? <table><thead><tr><th>Fan</th><th>Items</th><th>Postage</th><th>Parcel</th></tr></thead><tbody>
          {rows.map(({ fan, name, look, items, parcel, address, report }) => (
            <tr key={fan.address}><td data-l="Fan"><span className="person"><Flat id={look} /><b>{name}</b></span></td><td data-l="Items">{items}</td>
              <td data-l="Postage">{fan.postageRequestedAt ? `${show(fan.postage)}, ${fan.postagePaid ? "paid" : "not paid yet"}` : "Not asked yet"}</td>
              <td data-l="Parcel">{STATE[fan.parcel]}{parcel && <small>{parcel.carrier}, {parcel.number}</small>}
                {address && <details><summary>Address</summary><p className="where">{address}</p></details>}
                {report && <details open><summary>Report</summary><p>{report.body}</p>{report.file && <a href={report.file} target="_blank" rel="noopener">See the photo or video</a>}</details>}</td></tr>))}
        </tbody></table> : <p>Nobody has joined yet.</p>}
      </section>
      <section className="panel"><h2>Post an update</h2>
        <label>What&apos;s new?<textarea className="field" rows={3} maxLength={1000} value={update} onChange={(e) => setUpdate(e.target.value)} /></label>
        <PhotoField label="Add a photo (optional)" photos={updatePhoto} onChange={setUpdatePhoto} />
        <Do on={on} className="btn quiet" disabled={!update.trim()} work={async () => {
          await api(`/api/orders/${id}/posts`, "POST", { kind: "update", body: update, file: updatePhoto[0]?.path });
          setUpdate(""); setUpdatePhoto([]);
        }}>Post it</Do>
      </section>
      <section className="panel" id="questions"><h2>Questions</h2>
        {questions.length ? questions.map((q) => (
          <div className="qa" key={q.id}><article className="post"><Flat id={q.look} /><div className="say"><small>{q.name}</small><p>{q.body}</p></div></article>
            {q.answer ? <p>{q.answer}</p> : <><label>Your answer<textarea className="field" rows={2} maxLength={600} value={answers[q.id] ?? ""} onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })} /></label>
              <Do on={on} className="btn quiet" disabled={!answers[q.id]?.trim()} work={() => api(`/api/orders/${id}/posts`, "POST", { kind: "answer", question: q.id, body: answers[q.id] })}>Answer</Do></>}</div>
        )) : <p>No questions yet.</p>}
      </section>
      {running && (o.extension.shipBy === 0 || !o.tracked) && <section className="panel"><h2>Something changed?</h2>
        {o.extension.shipBy === 0 && now < o.shipBy + w.default_grace && <><label>Ask for more time, once<select className="field" value={minutes} onChange={(e) => setMinutes(Number(e.target.value))}>
          {[15, 30, 60].map((m) => <option key={m} value={m}>{m} minutes</option>)}</select></label>
          <Do on={on} className="btn quiet" work={send("propose_extension", { new_ship_by: BigInt(Math.min(o.shipBy + minutes * 60, o.shipBy + w.max_extension)) })}>Ask the fans</Do>
          <p className="small">Short test times. In the real design it&apos;s up to 30 days.</p></>}
        {!o.tracked && <><Do on={on} className="linkbtn" work={send("cancel_order")}>Cancel and give back {cash(cancelCost(o))}</Do>{about(cancelCost(o))}</>}
      </section>}
      {running && o.extension.shipBy > 0 && !o.extension.granted && <section className="panel"><h2>More time</h2>
        <p>{o.extension.approvedUnits} of {o.units} have agreed. More than half have to.</p></section>}
    </div>
  );
}
