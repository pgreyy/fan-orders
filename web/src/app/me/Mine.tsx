"use client";
import { useState } from "react";
import { api } from "@/client/api";
import { changeBack } from "@/client/money";
import { useSession } from "@/client/session";
import { CurrencySelect } from "@/ui/Currency";
import { Do, Problem, useDoing } from "@/ui/Do";
import { Flat } from "@/ui/Flat";
import { LOOKS } from "@/ui/flat";
import { MONEY_WORD, RATES, plain, type Currency } from "@/ui/money";

export function Mine({ name, look, held, receive, faucetUsed }: { name: string; look: string; held: { code: Currency; amount: number }[]; receive: Currency; faucetUsed: boolean }) {
  const { me, currency, save, signOut } = useSession(), on = useDoing();
  const [editing, setEditing] = useState(false), [draft, setDraft] = useState({ name, look });
  /** Leaves out crumbs too small to show. */
  const some = (code: Currency, amount: number) => plain(amount / 1e7, code) !== plain(0, code);
  const have = held.filter(({ code, amount }) => some(code, amount)), dollars = held.find(({ code }) => code === "USD")?.amount ?? 0;
  const worth = have.reduce((total, { code, amount }) => total + amount / 1e7 / RATES[code], 0) * RATES[currency];
  const to = currency === "USD" ? receive : currency; // what the change button changes dollars to
  const list = LOOKS.all, at = Math.max(0, list.indexOf(draft.look));
  const turn = (by: number) => setDraft({ ...draft, look: list[(at + by + list.length) % list.length] });
  const arrow = (d: string) => <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d={d} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>;
  return (
    <section className={editing ? "me-top editing" : "me-top"} aria-label="You">
      <div className="pic band portrait"><Flat id={editing ? draft.look : look} label={name} /></div>
      <div className="me-name">{editing ? <>
        <div className="pick"><button type="button" onClick={() => turn(-1)} aria-label="Previous look">{arrow("M15 5l-7 7 7 7")}</button><span aria-live="polite">Look {at + 1} of {list.length}</span>
          <button type="button" onClick={() => turn(1)} aria-label="Next look">{arrow("M9 5l7 7-7 7")}</button></div>
        <label>Your name<input className="field" maxLength={14} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></label>
        <Do on={on} disabled={!draft.name.trim()} work={async () => { if (await save(draft)) setEditing(false); }}>Save my stand</Do>
      </> : <><h2>{name}</h2><button type="button" className="linkbtn" onClick={() => setEditing(true)}>Change my stand</button>
        <button type="button" className="linkbtn" onClick={() => signOut()}>Sign out of this device</button></>}</div>
      <div className="purse"><span>You have</span>{have.length ? have.map(({ code, amount }) => <b key={code}>{plain(amount / 1e7, code)}</b>) : <b>{plain(0, currency)}</b>}
        {have.some(({ code }) => code !== currency) && <p className="about">About {plain(worth, currency)}{have.length > 1 && " in all"}</p>}
        <span className="pay-in">Show prices and pay in</span><CurrencySelect label="Show prices and pay in" />
        <span className="pay-in">Receive money in</span>
        <CurrencySelect label="Receive money in" value={receive} onPick={(code) => void on.run(() => api("/api/me", "PUT", { receive: code }))} />
        <p className="small">{receive === "USD" ? "Refunds stay in dollars." : me?.address.startsWith("G")
          ? "Refunds you collect are changed for you, no fee. Money that comes while you're away arrives in dollars."
          : "Refunds you collect are changed for you, no fee. When you leave an order, or money comes while you're away, it arrives in dollars."}</p>
        {to !== "USD" && some("USD", dollars) && <><Do on={on} className="btn quiet" work={(waiting) => changeBack(me!.address, to, BigInt(dollars), { waiting })}>Change {plain(dollars / 1e7, "USD")} to {MONEY_WORD[to]}</Do>
          <p className="small">{receive === "USD" ? "Refunds arrive in dollars. Change them here, no fee." : "Change them here, no fee."}</p></>}
        <Do on={on} className="btn quiet" disabled={faucetUsed} work={() => api("/api/faucet", "POST", { currency })}>Add test money</Do>
        {faucetUsed && <p className="small">You can add test money once a day.</p>}
        <Problem on={on} /></div>
    </section>
  );
}
