import config from "../config/testnet.json";
import { Status, type OrderFacts } from "./facts";
import { When } from "./When";

const STEPS = ["Joining", "Deposit locked", "Bought", "Box arrived", "Posting"];

export function progress(o: OrderFacts, now: number): { step: number; end?: string; bad?: boolean; until?: number } {
  if (o.status === Status.Defaulted) return { step: 5, end: "Paid from the deposit", bad: true };
  if (o.status === Status.Refunding || o.status === Status.Refunded) return { step: 5, end: "Refunded in full", bad: true };
  if (o.status === Status.Closed || (o.status === Status.Active && !o.unsettled)) return { step: 5, end: "Everyone has theirs" };
  if (o.status === Status.Open) return now < o.deadline ? { step: 0, until: o.deadline } : { step: 1, until: o.deadline + config.windows.lock_deposit };
  return { step: o.tracked || o.boxConfirmed ? 4 : o.receipt ? 3 : 2, until: o.shipBy };
}

/** `bare` is for the order page: no frame, and no closing date, which already stands next to the title. */
export function Steps({ facts, now, bare }: { facts: OrderFacts; now: number; bare?: boolean }) {
  const { step, end, bad, until } = progress(facts, now);
  return (
    <section className={bare ? "" : "panel"} aria-label="Where it is now">
      <h2>Where it is now</h2>
      <ol className={`steps${bad ? " bad" : ""}`}>
        {STEPS.map((name, i) => <li key={name} className={i === step ? "now" : i < step && !bad ? "done" : ""} aria-current={i === step ? "step" : undefined}><i />{name}</li>)}
      </ol>
      {end ? <p className={bad ? "end-line bad" : "end-line"}>{end}</p> : until && !(bare && step === 0) && <p>{until < now ? "This should have ended" : "This ends"}: <When at={until} /></p>}
    </section>
  );
}
