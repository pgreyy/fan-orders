"use client";
import { useState } from "react";
import { api } from "@/client/api";
import { changeBack } from "@/client/money";
import { useSession } from "@/client/session";
import { Do, Problem, useDoing } from "@/ui/Do";
import { Flat } from "@/ui/Flat";
import { LOOKS } from "@/ui/flat";
import { CURRENCIES, MONEY_WORD, RATES, SYMBOLS, arrives, inCurrency, plain, type Currency } from "@/ui/money";
import { Sheet } from "@/ui/Sheet";

/** A dropdown with the full names of the currencies. */
const Pick = ({ label, value, onPick, without }: { label: string; value: Currency; onPick: (code: Currency) => void; without?: Currency }) => (
  <label>{label}<select className="field" value={value} onChange={(e) => onPick(e.target.value as Currency)}>
    {(Object.entries(CURRENCIES) as [Currency, string][]).filter(([code]) => code !== without).map(([code, name]) => <option key={code} value={code}>{name}</option>)}
  </select></label>
);

export function Mine({ name, look, held, receive, faucetUsed }: { name: string; look: string; held: { code: Currency; amount: number }[]; receive: Currency; faucetUsed: boolean }) {
  const { me, currency, setCurrency, save, signOut, say } = useSession(), on = useDoing(), changing = useDoing(), saving = useDoing();
  const [editing, setEditing] = useState(false), [draft, setDraft] = useState({ name, look });
  /** Leaves out crumbs too small to show. */
  const some = (code: Currency, amount: number) => plain(amount / 1e7, code) !== plain(0, code);
  const have = held.filter(({ code, amount }) => some(code, amount)), dollars = held.find(({ code }) => code === "USD")?.amount ?? 0;
  const worth = have.reduce((total, { code, amount }) => total + amount / 1e7 / RATES[code], 0) * RATES[currency];
  const [panel, setPanel] = useState<"change" | "edit" | null>(null), shut = () => setPanel(null);
  const [to, setTo] = useState<Currency>("EUR"), [payIn, setPayIn] = useState(currency), [receiveIn, setReceiveIn] = useState(receive);
  const only = !have.length || (have.length === 1 && have[0].code === currency); // the big number says it all
  const openChange = () => { setTo(currency !== "USD" ? currency : receive !== "USD" ? receive : "EUR"); changing.setError(""); setPanel("change"); };
  const openEdit = () => { setPayIn(currency); setReceiveIn(receive); saving.setError(""); setPanel("edit"); };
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
        <button type="button" className="linkbtn sign-out" onClick={() => signOut()}>Sign out of this device</button></>}</div>
      <div className="purse"><span>{only ? "You have" : "You have about"}</span><b>{plain(worth, currency)}</b>
        {!only && <ul className="holds">{have.map(({ code, amount }) => <li key={code}>{plain(amount / 1e7, code)}</li>)}</ul>}
        <div className="pair">
          {some("USD", dollars) && <button type="button" className="btn quiet" aria-haspopup="dialog" onClick={openChange}>Change money</button>}
          <Do on={on} className="btn quiet" disabled={faucetUsed} work={() => api("/api/faucet", "POST", { currency })}>{faucetUsed ? "Added today" : "Add test money"}</Do>
        </div>
        <Problem on={on} />
        <p className="ways-in"><span>Pay in {SYMBOLS[currency]}, receive in {SYMBOLS[receive]}</span><button type="button" className="textlink" aria-haspopup="dialog" aria-label="Edit currencies" onClick={openEdit}>Edit</button></p></div>
      <Sheet open={panel === "change"} title="Change money" busy={!!changing.doing} onClose={shut}>
        <p className="from"><span>From dollars</span><b>{arrives(dollars, "USD")}</b></p>
        <Pick label="To" value={to} onPick={setTo} without="USD" />
        <p className="gets" aria-live="polite"><span>You get, no fee</span><b>{arrives(Number(inCurrency(BigInt(dollars), to)), to)}</b></p>
        <Do on={changing} disabled={!some("USD", dollars)} work={async (waiting) => { await changeBack(me!.address, to, BigInt(dollars), { waiting }); shut(); say(`Changed to ${MONEY_WORD[to]}`); }}>Change {arrives(dollars, "USD")} to {MONEY_WORD[to]}</Do>
        <Problem on={changing} />
      </Sheet>
      <Sheet open={panel === "edit"} title="Currencies" busy={!!saving.doing} onClose={shut}>
        <Pick label="Pay in" value={payIn} onPick={setPayIn} />
        <Pick label="Receive in" value={receiveIn} onPick={setReceiveIn} />
        <p className="small">Money that arrives while you&apos;re away stays in dollars until you change it.</p>
        <Do on={saving} work={async () => { if (receiveIn !== receive) await api("/api/me", "PUT", { receive: receiveIn }); if (payIn !== currency) setCurrency(payIn); shut(); }}>Save</Do>
        <Problem on={saving} />
      </Sheet>
    </section>
  );
}
