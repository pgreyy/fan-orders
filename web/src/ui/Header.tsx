"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useSession } from "../client/session";
import { Flat } from "./Flat";
import { Logo } from "./Logo";

function Mode() {
  const [night, setNight] = useState(false);
  useEffect(() => setNight(document.documentElement.dataset.mode === "dark"), []);
  const change = () => {
    const mode = night ? "light" : "dark";
    document.documentElement.dataset.mode = mode;
    try { localStorage.setItem("kachee-mode", mode); } catch { /* Private windows may refuse. */ }
    setNight(!night);
    dispatchEvent(new Event("kachee-mode"));
  };
  return (
    <button id="mode" type="button" onClick={change} aria-pressed={night} aria-label={night ? "Switch to light mode" : "Switch to dark mode"}>
      <svg className="moon" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.500A8.500 8.500 0 0 1 9.500 4 8.500 8.500 0 1 0 20 14.500z" fill="currentColor" /></svg>
      <svg className="sun" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="5" fill="currentColor" /><path d="M12 1v3M12 20v3M1 12h3M20 12h3M4.200 4.200l2.100 2.100M17.700 17.700l2.100 2.100M4.200 19.800l2.100-2.100M17.700 6.300l2.100-2.100" stroke="currentColor" strokeWidth="2.200" strokeLinecap="round" /></svg>
    </button>
  );
}

export function Header() {
  const home = usePathname() === "/";
  const { me, news } = useSession();
  return (
    <header>
      {home ? <a className="logo" href="#top"><Logo />Kachee</a> : <Link className="logo" href="/"><Logo back="var(--page)" />Kachee</Link>}
      <Link className="link" href="/orders">Orders</Link>
      <Mode />
      {me
        ? <Link className="mine" href="/me" aria-label={news ? `${me.name}, you have news` : me.name}>
          <Flat id={me.look} /><span>{me.name}</span>{news && <i className="dot" />}
        </Link>
        : <a className="btn" href={home ? "#start" : "/#start"}>Sign up</a>}
    </header>
  );
}
