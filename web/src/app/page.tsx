import Link from "next/link";
import { cardsHtml, hitsHtml } from "@/landing/cards";
import { Stage } from "@/landing/Stage";
import { getCurrency, landing, viewer } from "@/server/queries";
import { CurrencySelect } from "@/ui/Currency";
import { Flat } from "@/ui/Flat";
import { Footer } from "@/ui/Footer";
import { Finger, Google } from "@/ui/SignIcons";

/** Look, question, answer. */
const ASKS = [
  ["f1", "What if you really vanish?", "Then the fans still waiting share my deposit, plus any fees not yet paid out. I'm new, so I lock the full price and that's everything back. Only home postage I already got isn't included. Each order shows the least you'd get before you join."],
  ["f27", "What if too few of us join?", "I buy nothing, and each fan is refunded the whole $22.40."],
  ["f5", "Can I drop out?", "Yes, until the join date, and your whole payment comes back to you. After that I'm out shopping with it."],
  ["f24", "What if mine turns up fake, bent or not at all?", "Film yourself opening it and report it. Your share stays frozen, and Kachee decides within 14 days."],
  ["f9", "Who pays to post it to me?", "You do, once the big box reaches me. The most it can cost is shown before you join. Customs, if your country charges it, is yours too."],
  ["f15", "Is this a crypto app?", "Stellar does the work underneath. You never touch a wallet or a coin: you log in with Google or your fingerprint, face or screen lock, and pay in your own money."],
  ["f20", "What's your cut?", "I set my own fee, and here it's $2. Kachee takes 2%, and only gets it once your parcel arrives."],
  ["f8", "Can I run one too?", "Yes. Pass an ID check and lock the deposit: 100% of the order at first, 85% after 10 finished orders and 70% after 20."],
] as const;

export default async function Home() {
  const [me, currency] = await Promise.all([viewer(), getCurrency()]);
  const { lists, all } = await landing(me?.address);
  return (
    <>
<div id="stage" />
<main>
<div id="tale">
<section className="step hero" id="top"><div className="hold"><div data-s="0">
<h1><span>Order from Korea</span> <span>and Japan, together</span></h1>
<p className="on-wide">Kachee is where fans join one big order and split the shipping. A fellow fan does the buying, and puts down a deposit that pays you back if they disappear.</p>
<p className="on-phone"><span>Split the shipping with other fans.</span> <span>A locked deposit protects your money.</span></p>
<Link className="btn red on-phone" id="browse" href="/orders">Browse orders</Link>
<form id="find" role="search"><svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M10.500 4a6.500 6.500 0 1 1 0 13 6.500 6.500 0 0 1 0-13zM15.500 15.500L21 21" fill="none" stroke="currentColor" strokeWidth="2.600" strokeLinecap="round"/></svg><input id="q" type="search" autoComplete="off" placeholder="What are you looking for?" aria-label="What are you looking for?" /></form>
<div id="hits" aria-live="polite" dangerouslySetInnerHTML={{ __html: hitsHtml(all.slice(0, 3), currency) }} />
</div></div></section>

<section className="step " id="story"><div className="hold"><div className="card" data-s="1">
<h2>You want one album from Seoul</h2>
<p>It&apos;s about $16. Posting it abroad on its own can cost more than that.</p>
</div></div></section>

<section className="step long"><div className="hold"><div className="card" data-s="2" data-e="3.12">
<h2>Mina is a fan too</h2>
<p>She buys for 40 of you in one order. Everyone splits the shipping, and she earns $2 from each fan.</p>
</div></div></section>

<section className="step " id="protect"><div className="hold"><div className="card" data-s="4">
<h2>First, she locks a deposit</h2>
<p>She&apos;s new, so she puts in $800, the full price of the order, before your money is released to her. The box only opens when the albums arrive, or when she vanishes.</p>
</div></div></section>

<section className="step long"><div className="hold"><div className="card" data-s="5" data-e="6">
<h2>Everyone gets their album</h2>
<p>The shop sends one big box to Mina. She posts all 40 albums, gets her deposit back and keeps the $80 she earned.</p>
</div></div></section>

<section className="step long" id="leaves"><div className="hold"><div className="card" data-s="6.75" data-k="7" data-e="8">
<h2>And if she disappears halfway?</h2>
<p>Say only eight albums had arrived. Her deposit pays back the 32 fans still waiting.</p>
<div id="pay"><b className="big">$22.40</b><span>back to each of them, everything they paid</span></div>
</div></div></section>

<section className="step " id="run"><div className="hold"><div className="card" data-s="9">
<h2>New organisers put down more</h2>
<p>The deposit is 100% of the order until someone has finished 10 orders. Then it&apos;s 85%, and after 20 it&apos;s 70%. It never goes lower.</p>
</div></div></section>

<section className="step" id="orders"><div className="hold"><div className="card ord" data-s="10">
<div className="ohead"><h2 id="oh">Orders you can join today</h2><fieldset className="seg tabs" aria-label="Which orders"><label><input type="radio" name="tab" value="open" defaultChecked /><span>Open now</span></label><label><input type="radio" name="tab" value="soon" /><span>Coming up</span></label><label><input type="radio" name="tab" value="want" /><span>Wanted</span></label></fieldset><CurrencySelect id="cur" /></div>
<div className="olist" dangerouslySetInnerHTML={{ __html: cardsHtml(lists.open, "open", currency) }} />
</div></div></section>

<section className="step" id="start"><div className="hold"><div className="card" data-s="11">
<form id="make">
<h2>Make your stand</h2>
<p>This is you on Kachee. Fans and organisers see it when you join an order.</p>
<fieldset className="seg" aria-label="Show looks for"><label><input type="radio" name="group" value="women" /><span>Women</span></label><label><input type="radio" name="group" value="men" /><span>Men</span></label><label><input type="radio" name="group" value="all" defaultChecked /><span>All</span></label></fieldset>
<div className="pick"><button type="button" id="prev" aria-label="Previous look"><svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/></svg></button><span id="count" aria-live="polite">Look 1</span><button type="button" id="next" aria-label="Next look"><svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/></svg></button></div>
<label htmlFor="name">Your name</label><input id="name" maxLength={14} autoComplete="off" placeholder="What should fans call you?" required />
<button className="btn line" id="google"><Google />Continue with Google</button>
<button className="btn line" id="sign"><Finger />Use fingerprint, face or screen lock</button>
<p className="small">Test version: play money</p>
<button className="linkbtn" type="button" id="already">Already signed up? Log in</button>
</form>
<div id="made" hidden aria-live="polite"><h2 id="hi">You&apos;re in</h2><p>Your stand is on the table. Pick the order you want to join first.</p><div className="row"><Link className="btn red" id="toOrders" href="/orders">Find your first order</Link></div><button className="linkbtn" id="again" type="button">Change my stand</button></div>
</div></div></section>
</div>

<div id="plain" className="end">
<section className="sec band" id="paying">
<div className="head"><h2>Paying is the easy part</h2></div>
<div className="pays">
<article className="pay3"><div><Flat id="globe" /></div><div><h3>Pay in your own currency</h3><p>Your money is swapped to dollars as you join, in the same step.</p></div></article>
<article className="pay3"><div><Flat id="finger" /></div><div><h3>Sign up without a password</h3><p>Use Google, or your fingerprint, face or screen lock.</p></div></article>
<article className="pay3"><div><Flat id="van" /></div><div><span className="soon">Coming next</span><h3>Courier partners</h3><p>Cheaper labels inside Kachee, with tracking filled in for you.</p></div></article>
</div>
</section>

<section className="sec" id="questions">
<div className="head"><h2>Ask Mina</h2></div>
<div className="talk"><div id="ans" aria-live="polite"><p className="say">{ASKS[0][2]}</p><span><Flat id="mina" /></span></div><div className="asks">{ASKS.map(([look, question, answer], i) => <button className="ask" type="button" key={look} aria-pressed={i === 0} data-a={answer}><span><Flat id={look} /></span><span className="say">{question}</span></button>)}</div></div>
</section>
<Footer />
</div>
</main>
<div id="tags" />
<div id="hint">Scroll to follow Mina&apos;s order</div>
<Stage lists={lists} all={all} />
    </>
  );
}
