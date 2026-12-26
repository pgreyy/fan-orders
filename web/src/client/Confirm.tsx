"use client";
import { useEffect, useRef, useState } from "react";
import { MONEY_WORD, exact } from "../ui/money";
import { Cancelled } from "./api";
import type { Money, Moves } from "./moves";

interface Asked { moves: Moves; change?: Money; answer(yes: boolean): void }
let show: ((asked: Asked) => void) | undefined;

/** Asks a Google user before money moves, because there is no fingerprint prompt. `change` is what the dollars they get are changed to right after. Throws Cancelled for "Not now". */
export async function confirmMoney(moves: Moves, change?: Money): Promise<void> {
  if (!moves.pay.length && !moves.get.length && !moves.others.length) return;
  if (!show) throw new Error("nowhere to ask");
  if (!(await new Promise<boolean>((answer) => show!({ moves, change, answer })))) throw new Cancelled();
}

const list = (money: Money[], paying = true) => money.map((m) => exact(m.amount, m.currency, paying)).join(" and ");
function words({ pay, get, others }: Moves, change?: Money): [title: string, text: string, button: string] {
  if (change) return [`Get ${list([change], false)}?`, `${list(get, false)} comes to you and is changed to ${MONEY_WORD[change.currency]} right away.${others.length ? ` Other people are paid ${list(others)} in the same step.` : ""}`, `Get ${list([change], false)}`];
  if (pay.length && get.length) return [`Change ${list(pay)} to ${list(get, false)}?`, "It's swapped in your Kachee money right away.", `Change ${list(pay)}`];
  if (pay.length) return [`Pay ${list(pay)}?`, "This is taken from your Kachee money now.", `Pay ${list(pay)}`];
  if (get.length) return [`Get ${list(get, false)}?`, `This goes to your Kachee money now.${others.length ? ` Other people are paid ${list(others)} in the same step.` : ""}`, `Get ${list(get, false)}`];
  return [`Pay out ${list(others)}?`, "This money goes from the order to other people now. It can't be called back.", `Pay out ${list(others)}`];
}

export function Confirm() {
  const box = useRef<HTMLDialogElement>(null), [asked, setAsked] = useState<Asked | null>(null);
  useEffect(() => { show = setAsked; return () => { show = undefined; }; }, []);
  useEffect(() => { if (asked && !box.current?.open) box.current?.showModal(); }, [asked]);
  const answer = (yes: boolean) => { asked?.answer(yes); setAsked(null); box.current?.close(); };
  const [title, text, button] = asked ? words(asked.moves, asked.change) : ["", "", ""];
  return (
    <dialog ref={box} className="card" aria-labelledby="confirm-title" onCancel={(e) => { e.preventDefault(); answer(false); }}>
      <h2 id="confirm-title">{title}</h2><p>{text}</p>
      <button type="button" className="btn red" onClick={() => answer(true)}>{button}</button>
      <button type="button" className="linkbtn" onClick={() => answer(false)}>Not now</button>
    </dialog>
  );
}
