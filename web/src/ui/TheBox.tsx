import { usd, vanished, type OrderFacts, Status } from "./facts";
import { round, type Currency } from "./money";
import type { Voice } from "../server/order";

/** Before the deposit is in: one short notice with an open lock. */
export const NotLocked = ({ name, voice }: { name: string; voice: Voice }) => (
  <section className="panel not-locked">
    <svg width="54" height="54" viewBox="0 0 54 54" aria-hidden="true"><rect x="3" y="22" width="48" height="29" rx="5" fill="var(--band)" stroke="var(--boxline)" strokeWidth="2" /><path d="M19 27v-9a8 8 0 0 1 16 0" fill="none" stroke="var(--ink)" strokeWidth="4" strokeLinecap="round" /><rect x="15" y="27" width="24" height="18" rx="4" fill="#FFC93C" /><circle cx="27" cy="36" r="3" fill="var(--hole)" /></svg>
    <div><h2>{name} hasn&apos;t locked {voice.their} deposit yet</h2>
      <p>Until {voice.they} {voice.they === "they" ? "do" : "does"}, {voice.they} {voice.gets} nothing and you can be refunded in full.</p></div>
  </section>
);

/** The clear box with the deposit in it: gold $20 blocks under a padlock. */
export function TheBox({ facts, name, voice, currency }: { facts: OrderFacts; name: string; voice: Voice; currency: Currency }) {
  const need = facts.depositRequired || Math.ceil((facts.purchase * facts.depositBps) / 10_000);
  const inside = facts.status === Status.Open || facts.status === Status.Refunding ? facts.organiserDeposit + facts.backerDeposit : facts.depositLeft;
  // One block is $20. Bigger deposits keep the same number of blocks, so the box is always filled in proportion.
  const count = Math.max(1, Math.min(40, Math.ceil(usd(need) / 20)));
  const filled = need ? Math.ceil((count * inside) / need - 1e-9) : 0;
  const columns = Math.min(10, Math.max(8, Math.ceil(count / 4))), rows = Math.ceil(count / columns);
  const w = 56, h = 38, left = (640 - columns * w) / 2;
  const locked = inside > 0;
  const words = facts.status === Status.Open && !locked
    ? `${name} hasn't locked ${voice.their} deposit yet. Until ${voice.they} ${voice.they === "they" ? "do" : "does"}, ${voice.they} ${voice.gets} nothing and you can be refunded in full.`
    : vanished(facts) && facts.status === Status.Closed ? `${name} vanished, so the deposit paid the fans.`
    : facts.status === Status.Open && inside < need ? `When all ${round(usd(need), currency)} is in, ${name} gets the money to buy with.`
    : facts.status === Status.Closed ? `The parcels arrived, so ${name} has the deposit back.`
    : facts.status === Status.Refunded || facts.status === Status.Refunding ? "Everyone gets their whole payment back."
    : !locked ? "The deposit went to the fans." : "";
  return (
    <section className="panel the-box" aria-label="The box">
      <h2>The box</h2>
      <svg viewBox="0 0 640 270" role="img" aria-label={locked ? `${round(usd(inside), currency)} locked` : "The box is empty"}>
        <ellipse cx="320" cy="246" rx="300" ry="14" fill="var(--cast)" opacity=".12" />
        <path d="M40 60 76 32h488l36 28" fill="none" stroke="var(--boxline)" strokeWidth="4" strokeLinejoin="round" />
        <g>
          {Array.from({ length: count }, (_, i) => {
            const x = left + (i % columns) * w, y = 236 - h * (1 + Math.floor(i / columns)), on = i < filled;
            return (
              <g key={i} className={on ? "gold" : "gold gone"} style={{ transitionDelay: `${(count - i) * 18}ms` }}>
                <rect x={x + 2} y={y + 2} width={w - 4} height={h - 4} rx="5" fill="#FFD24A" stroke="#fff" strokeOpacity=".75" strokeWidth="2" />
                <text x={x + w / 2} y={y + h / 2 + 7} textAnchor="middle" fill="#6B4300">$20</text>
              </g>
            );
          })}
        </g>
        <rect x="40" y={Math.min(60, 236 - rows * h - 14)} width="560" height={236 - Math.min(60, 236 - rows * h - 14)} rx="10" fill="var(--boxfill)" stroke="var(--boxline)" strokeWidth="4" />
        <path d="M84 70l58 0-86 150 0-104z" fill="#fff" opacity=".16" />
        <g transform="translate(320 214)" className={locked ? "" : "open"}>
          <path className="shackle" d="M-15-2v-14a15 15 0 0 1 30 0v14" fill="none" stroke="var(--shackle)" strokeWidth="8" strokeLinecap="round" />
          <rect x="-25" y="-4" width="50" height="40" rx="8" fill="#F2B92E" stroke="#fff" strokeWidth="3" />
          <circle cx="0" cy="13" r="6" fill="var(--hole)" /><rect x="-2.500" y="14" width="5" height="13" rx="2" fill="var(--hole)" />
        </g>
      </svg>
      {locked && <p className="locked"><b>{round(usd(inside), currency)}</b> {facts.status === Status.Open ? `of ${round(usd(need), currency)} ` : ""}locked</p>}
      {words && <p>{words}</p>}
    </section>
  );
}
