"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import type { Tab } from "@/landing/cards";
import { CurrencySelect } from "@/ui/Currency";

const TABS: [Tab, string][] = [["open", "Open now"], ["soon", "Coming up"], ["want", "Wanted"]];
const address = (tab: Tab, q: string) => `/orders?tab=${tab}${q.trim() ? `&q=${encodeURIComponent(q.trim())}` : ""}`;

export function Filters({ tab, q }: { tab: Tab; q: string }) {
  const router = useRouter(), [text, setText] = useState(q), [, go] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => setText(q), [q]);
  const type = (value: string) => {
    setText(value);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => go(() => router.replace(address(tab, value), { scroll: false })), 300);
  };
  return (
    <div className="filters">
      <fieldset className="seg tabs" aria-label="Which orders">{TABS.map(([value, label]) => (
        <label key={value}><input type="radio" name="tab" value={value} checked={tab === value}
          onChange={() => go(() => router.push(address(value, text), { scroll: false }))} /><span>{label}</span></label>))}
      </fieldset>
      <form className="find" role="search" onSubmit={(e) => e.preventDefault()}>
        <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M10.500 4a6.500 6.500 0 1 1 0 13 6.500 6.500 0 0 1 0-13zM15.500 15.500L21 21" fill="none" stroke="currentColor" strokeWidth="2.600" strokeLinecap="round" /></svg>
        <input type="search" className="field" value={text} onChange={(e) => type(e.target.value)} autoComplete="off" placeholder="What are you looking for?" aria-label="What are you looking for?" />
      </form>
      <CurrencySelect />
    </div>
  );
}
