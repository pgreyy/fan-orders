"use client";
import { useState, type RefObject } from "react";
import { pay } from "@/client/money";
import { useSession } from "@/client/session";
import { Do, Problem, refreshOrder, useDoing } from "@/ui/Do";
import { earnings, usd, type OrderFacts, type backing } from "@/ui/facts";
import { CurrencySelect } from "@/ui/Currency";
import { RATES, dollarsNote, payDollars, price, usesDollars, type Purse } from "@/ui/money";
import { When } from "@/ui/When";

/** The form for putting money into someone's deposit. */
export function Back({ form, id, facts: o, name, room, purse }: {
  form: RefObject<HTMLDialogElement | null>; id: string; facts: OrderFacts; name: string; room: NonNullable<ReturnType<typeof backing>>; purse: Purse | null;
}) {
  const { me, currency, say } = useSession(), on = useDoing();
  const [text, setText] = useState(""), [sure, setSure] = useState(false);
  const show = (units: number) => price(usd(units), currency);
  const typed = Math.round((Number(text.replace(/,/g, "")) / RATES[currency]) * 1e7);
  // An amount typed in another currency can miss the limits by a rounding, so it snaps to them.
  const near = (limit: number) => Math.abs(typed - limit) * RATES[currency] < 1e7 && currency !== "USD";
  const amount = near(room.most) ? room.most : near(room.least) ? room.least : typed;
  const ok = Number.isFinite(amount) && amount >= room.least && amount <= room.most;
  const inDollars = ok && usesDollars(purse, amount, currency);
  const suggest = [...new Set([room.least, Math.round(room.most / 2), room.most])].filter((units) => units >= room.least);
  const plain = (units: number) => (usd(units) * RATES[currency]).toFixed(["KRW", "JPY"].includes(currency) ? 0 : 2);

  return (
    <dialog ref={form} className="card" aria-label="Back this order" onClose={() => setSure(false)}>
      <h2>Back this order</h2>
      <p>{name} has to lock {show(room.deposit)}. Backers can still add {show(room.most)} of it.</p>
      <label>How much do you put in?<input className="field" inputMode="decimal" autoComplete="off" placeholder={`${plain(room.least)} to ${plain(room.most)}`} value={text} onChange={(e) => setText(e.target.value)} /></label>
      <div className="amounts">{suggest.map((units) => <button key={units} type="button" className="btn quiet" onClick={() => setText(plain(units))}>{show(units)}</button>)}</div>
      <CurrencySelect />
      {text && !ok && <p className="small">Put in from {show(room.least)} to {show(room.most)}.</p>}
      <dl>
        <div><dt>You&apos;d earn, if every parcel arrives</dt><dd>{show(earnings(o, ok ? amount : room.most))}{!ok && ` on ${show(room.most)}`}</dd></div>
        <div><dt>You&apos;re paid</dt><dd>when the order is finished</dd></div>
        <div><dt>{name} has to post by</dt><dd><When at={o.shipBy} /></dd></div>
      </dl>
      <p>You can&apos;t pull out early. If the deposit isn&apos;t complete by <When at={o.lockUntil} />, all your money can be sent back.</p>
      <p><b>If {name} vanishes, you can lose everything you put in.</b> The fans are paid back first.</p>
      <label className="check"><input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} />If {name} vanishes, I can lose all of this.</label>
      <Do on={on} disabled={!ok || !sure} work={async (waiting) => {
        await pay("deposit", me!.address, id, amount, inDollars ? "USD" : currency, {}, { waiting });
        form.current?.close();
        setText("");
        say("You're backing this order");
        await refreshOrder(id);
      }}>{!ok ? "Back this order" : inDollars ? payDollars(amount) : `Put in ${show(amount)}`}</Do>
      <p className="small">{inDollars ? dollarsNote(currency) : "Test version: play money."}</p>
      <Problem on={on} />
      <button type="button" className="linkbtn" onClick={() => form.current?.close()}>Not now</button>
    </dialog>
  );
}
