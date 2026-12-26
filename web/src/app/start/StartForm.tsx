"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { act } from "@/client/account";
import { Say, api } from "@/client/api";
import { useSession } from "@/client/session";
import config from "@/config/testnet.json";
import { left } from "@/landing/cards";
import { Do, Problem, useDoing } from "@/ui/Do";
import { LADDER, depositBpsFor, depositNeeded, quote, usd, type RecordFacts } from "@/ui/facts";
import { Flat } from "@/ui/Flat";
import { atLeast, price, round } from "@/ui/money";
import { PhotoField, type Photo } from "@/ui/PhotoField";
import { Share } from "@/ui/Share";
import { day } from "@/ui/when";

interface Item { name: string; price: string; shipping: string; max: string }
interface Form { minimum: string; closes: string; posts: string; fee: string; postage: string; lock?: string; rows: Item[] }
const EMPTY: Item = { name: "", price: "", shipping: "", max: "" };
const units = (text: string) => Math.round((Number(text.replace(",", ".")) || 0) * 1e7);
const whole = (text: string) => Math.max(0, Math.floor(Number(text) || 0));
/** The value a date and time field wants, in the visitor's own time. */
const local = (ms: number) => new Date(ms - new Date(ms).getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
const DAY = 86_400_000;
/** How long the deposit may take, in seconds. The first one is the shortest the contract takes. */
const LOCKS = (shortest: number): [number, string][] => [[shortest, `${shortest / 60} minutes`], ...[3, 14, 30, 45, 60].map((days): [number, string] => [days * 86_400, `${days} days`])];

export function StartForm({ record, lockDeposit, from, draft }: {
  record: RecordFacts | null; lockDeposit: number;
  from: { title: string; city: string; art: string | null; wanted: string | null; release: string | null } | null;
  draft: { title: string; city: string; link: string | null; photos: Photo[]; items: string[]; form?: Form } | null;
}) {
  const { me, currency } = useSession(), on = useDoing(), router = useRouter();
  const [title, setTitle] = useState(from?.title ?? ""), [city, setCity] = useState(from?.city ?? ""), [link, setLink] = useState(draft?.link ?? "");
  const [photos, setPhotos] = useState<Photo[]>(draft?.photos ?? []);
  const [items, setItems] = useState<Item[]>(draft?.form?.rows ?? [EMPTY]);
  const [minimum, setMinimum] = useState(draft?.form?.minimum ?? ""), [fee, setFee] = useState(draft?.form?.fee ?? ""), [postage, setPostage] = useState(draft?.form?.postage ?? "");
  const [lock, setLock] = useState(Number(draft?.form?.lock) || lockDeposit);
  const [closes, setCloses] = useState(""), [posts, setPosts] = useState("");
  const [later, setLater] = useState(false), [opens, setOpens] = useState("");
  const [today, setToday] = useState(0), [opened, setOpened] = useState<string | null>(null), [live, setLive] = useState<string | null>(null);
  useEffect(() => { setToday(Date.now()); setCloses(local(Date.now() + 14 * DAY)); setPosts(local(Date.now() + 44 * DAY)); }, []);

  const terms = { items: items.map((item) => ({ price: units(item.price), shipping: units(item.shipping), max: whole(item.max) })), fee: units(fee) };
  const spots = terms.items.reduce((n, item) => n + item.max, 0), least = whole(minimum);
  const purchase = terms.items.reduce((n, item) => n + (item.price + item.shipping) * item.max, 0);
  const bps = depositBpsFor(record?.finished ?? 0), deposit = depositNeeded(purchase, bps);
  const one = quote({ items: terms.items, fee: terms.fee }, terms.items.map((_, i) => (i ? 0 : 1)));
  const show = (n: number) => price(usd(n), currency), big = (n: number) => round(usd(n), currency);
  const cap = record?.cap ?? 500e7, over = purchase + (record?.running ?? 0) > cap;
  const tooMuch = terms.fee > 0 && terms.items.some((item) => item.price + item.shipping > 0 && terms.fee * 10_000 > (item.price + item.shipping) * 1_500);
  const closing = Math.floor(new Date(closes).getTime() / 1000), posting = Math.floor(new Date(posts).getTime() / 1000);
  const checked = !!record && record.idUntil > today / 1000;

  const problem = !title.trim() ? "Give it a title." : !city.trim() ? "Say which city it comes from."
    : link.trim() && !/^https:\/\/./.test(link.trim()) ? "The shop link has to start with https://"
    : items.some((item) => !item.name.trim()) ? "Give every item a name." : terms.items.some((item) => !item.price || !item.max) ? "Every item needs a price and a number."
    : !least || least > spots ? "The minimum has to be between 1 and the number you can get."
    : !later && !(closing * 1000 > today && closing * 1000 <= today + 60 * DAY) ? "Pick a closing date in the next 60 days."
    : !later && !(posting > closing + lock && posting <= closing + 180 * 86_400) ? "The posting date has to come after the time to lock the deposit, and at most 180 days after closing."
    : tooMuch ? "Your fee can be at most 15%." : over ? "over" : later && !(new Date(`${opens}T00:00:00Z`).getTime() > today) ? "Pick an opening date after today." : null;

  const page = () => ({ title, city, link: link.trim() || null, photos: photos.map((photo) => photo.path), items: items.map((item) => item.name), wanted: from?.wanted, release: from?.release });
  const open = async (waiting: () => void) => {
    if (later) {
      await api("/api/releases", "POST", { ...page(), opens, form: { minimum, closes, posts, fee, postage, lock: String(lock), rows: items } });
      router.push("/orders?tab=soon");
      return;
    }
    let id = opened;
    if (!id) {
      const made = await act("orders", "open_order", { organiser: me!.address, terms: {
        token: config.tokens.USD, min_units: least, join_deadline: BigInt(closing), lock_deposit: BigInt(lock), ship_by: BigInt(posting),
        items: terms.items.map((item) => ({ price: BigInt(item.price), group_shipping: BigInt(item.shipping), max_quantity: item.max })),
        fee_per_unit: BigInt(terms.fee), max_postage: BigInt(units(postage)),
      } }, { waiting });
      if (made === undefined) throw new Say("Your order is open. Look for it under your profile.");
      id = String(made);
      setOpened(id);
    }
    await api("/api/orders", "POST", { id, ...page() });
    setLive(id);
  };
  const change = (i: number, key: keyof Item, value: string) => setItems(items.map((item, k) => (k === i ? { ...item, [key]: value } : item)));

  if (live) return (
    <div className="empty"><Flat id={from?.art} photo={photos[0]?.url} label={title} /><h2>It&apos;s live. Now tell your friends.</h2>
      <Share path={`/orders/${live}`} title={title} className="btn red" /><a className="linkbtn" href={`/orders/${live}`}>See the order</a></div>
  );
  return (
    <div className="start">
      <div className="sections">
        <section className="panel"><h2>What are you buying?</h2>
          <div className="fields">
            <label>Title<input className="field" maxLength={60} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
            <label>City<input className="field" maxLength={40} value={city} onChange={(e) => setCity(e.target.value)} /></label>
            <label className="span">Shop link<input className="field" type="url" maxLength={500} placeholder="https://" value={link} onChange={(e) => setLink(e.target.value)} /></label>
          </div>
          <PhotoField label="Add photos (up to 4)" most={4} photos={photos} onChange={setPhotos} />
          {items.map((item, i) => (
            <fieldset className="item" key={i}><legend>{items.length > 1 ? `Item ${i + 1}` : "Item"}</legend>
              <label className="span">Name<input className="field" maxLength={60} value={item.name} onChange={(e) => change(i, "name", e.target.value)} /></label>
              <label>Price in dollars<input className="field" inputMode="decimal" value={item.price} onChange={(e) => change(i, "price", e.target.value)} /></label>
              <label>Shipping each<input className="field" inputMode="decimal" value={item.shipping} onChange={(e) => change(i, "shipping", e.target.value)} /></label>
              <label>How many can you get?<input className="field" inputMode="numeric" value={item.max} onChange={(e) => change(i, "max", e.target.value)} /></label>
              {items.length > 1 && <button type="button" className="linkbtn" onClick={() => setItems(items.filter((_, k) => k !== i))}>Remove this item</button>}
            </fieldset>
          ))}
          {items.length < 8 && <button type="button" className="btn quiet" onClick={() => setItems([...items, EMPTY])}>Add another item</button>}
        </section>
        <section className="panel"><h2>How many fans do you need?</h2>
          <div className="fields">
            <label>Minimum<input className="field" inputMode="numeric" value={minimum} onChange={(e) => setMinimum(e.target.value)} /></label>
            <label>Closing date<input className="field" type="datetime-local" value={closes} min={today ? local(today) : undefined} max={today ? local(today + 60 * DAY) : undefined} onChange={(e) => setCloses(e.target.value)} /></label>
            <label>Date you&apos;ll post by<input className="field" type="datetime-local" value={posts} min={closes} onChange={(e) => setPosts(e.target.value)} /></label>
          </div>
        </section>
        <section className="panel"><h2>What do you earn?</h2>
          <div className="fields">
            <label>Your fee per item, in dollars<input className="field" inputMode="decimal" value={fee} onChange={(e) => setFee(e.target.value)} /></label>
            <label>Most you&apos;ll ask for home postage<input className="field" inputMode="decimal" value={postage} onChange={(e) => setPostage(e.target.value)} /></label>
          </div>
          {spots > 0 && terms.fee > 0 && <p className="lead">If all {spots} join, you earn {big(terms.fee * spots)}.</p>}
          {tooMuch && <p className="problem">Your fee can be at most 15%.</p>}
        </section>
        <section className="panel"><h2>Your deposit</h2>
          {purchase > 0 && !over && <p className="lead">Fans will pay you {big(purchase)}. You lock {big(deposit)} first. It comes back when the parcels arrive.</p>}
          {over && <p className="problem">You can run up to {big(cap)} at a time for now. It grows to twice your biggest finished order.</p>}
          <ul className="ladder">{LADDER.map((step) => (
            <li key={step.from} className={bps === step.bps ? "now" : ""}><b>{step.bps / 100}%</b>{step.from ? `after ${step.from} orders` : "first 10 orders"}</li>))}</ul>
          <label>Time to lock it after closing<select className="field" value={lock} onChange={(e) => setLock(Number(e.target.value))}>
            {LOCKS(lockDeposit).map(([seconds, words]) => <option key={seconds} value={seconds}>{words}</option>)}</select></label>
          <p className="small">Backers can put in up to a quarter for you and share part of your fee. Pick a longer time if you want them. If the deposit isn&apos;t complete by then, fans get everything back.</p>
        </section>
        <section className="panel"><h2>When does it open?</h2>
          <fieldset className="seg tabs two" aria-label="When does it open?">
            <label><input type="radio" name="when" checked={!later} onChange={() => setLater(false)} /><span>Now</span></label>
            <label><input type="radio" name="when" checked={later} onChange={() => setLater(true)} /><span>Show it first</span></label></fieldset>
          {later && <label>Opening date<input className="field" type="date" value={opens} min={today ? local(today + DAY).slice(0, 10) : undefined} onChange={(e) => setOpens(e.target.value)} /></label>}
          {!me ? <a className="btn red" href="/#start" onClick={() => sessionStorage.setItem("kachee-back", location.pathname + location.search)}>Sign up to run an order</a>
            : record?.defaulted ? <p className="problem">Took fans&apos; money and disappeared. Can&apos;t run orders any more.</p>
            : !later && !checked ? <><Do on={on} work={() => api("/api/id-check", "POST")}>Pass the test ID check</Do><p className="small">The real version checks your ID here. This one doesn&apos;t ask for documents.</p></>
            : <><Do on={on} money disabled={!!problem} work={open}>{later ? "Show it first" : "Open the order"}</Do>{problem && problem !== "over" && <p>{problem}</p>}</>}
          <Problem on={on} />
        </section>
      </div>
      <aside className="preview"><article className="o tall"><div className="pic portrait"><Flat id={from?.art} photo={photos[0]?.url} /></div>
        <h3>{title || "Your order"}</h3><p>{later ? `From ${city || "Seoul"}${opens ? `. Opens ${day(new Date(opens).getTime() / 1000)}` : ""}` : `From ${city || "Seoul"}${spots ? `. ${left(spots)} of ${spots}` : ""}`}</p>
        {one.purchase > 0 && <div className="price"><b>{show(one.total)}</b><span>{atLeast(usd(Math.floor((one.purchase * bps) / 10_000) + one.fee + one.appFee), usd(one.total), "the organiser", currency)}</span></div>}</article></aside>
    </div>
  );
}
