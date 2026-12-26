"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { goBack, useSession } from "../client/session";
import { Flat } from "./Flat";
import { Logo } from "./Logo";
import { Row } from "./MenuIcons";

function useMode() {
  const [night, setNight] = useState(false);
  useEffect(() => setNight(document.documentElement.dataset.mode === "dark"), []);
  const change = () => {
    const mode = night ? "light" : "dark";
    document.documentElement.dataset.mode = mode;
    document.getElementById("bar")?.remove();
    if (mode === "dark") document.head.prepend(Object.assign(document.createElement("meta"), { id: "bar", name: "theme-color", content: "#1D1F24" }));
    try { localStorage.setItem("kachee-mode", mode); } catch { /* Private windows may refuse. */ }
    setNight(!night);
    dispatchEvent(new Event("kachee-mode"));
  };
  return { night, change };
}
type Mode = ReturnType<typeof useMode>;

const ModeButton = ({ night, change }: Mode) => (
  <button id="mode" type="button" onClick={change} aria-pressed={night} aria-label={night ? "Switch to light mode" : "Switch to dark mode"}>
    <svg className="moon" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.500A8.500 8.500 0 0 1 9.500 4 8.500 8.500 0 1 0 20 14.500z" fill="currentColor" /></svg>
    <svg className="sun" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="5" fill="currentColor" /><path d="M12 1v3M12 20v3M1 12h3M20 12h3M4.200 4.200l2.100 2.100M17.700 17.700l2.100 2.100M4.200 19.800l2.100-2.100M17.700 6.300l2.100-2.100" stroke="currentColor" strokeWidth="2.200" strokeLinecap="round" /></svg>
  </button>
);

/** The same four links in the bar and in the menu, where they have icons. The last two are places on the home page. */
const Links = () => <>
  <Link href="/orders">Browse orders</Link>
  <Link href="/start">Run an order</Link>
  <a href="/#story">How it works</a>
  <a href="/#questions">Questions</a>
</>;

/** Below 1024px: the three lines and the panel under the header. */
function Menu({ night, change }: Mode) {
  const { me, signIn, signOut, say } = useSession(), path = usePathname(), router = useRouter();
  const logIn = async () => {
    setOpen(false);
    try { goBack(await signIn(), router.push); } catch (error) { say((error as Error).message); }
  };
  const [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null);
  const close = () => setOpen(false), here = (page: string) => path === page ? "page" as const : undefined;
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); button.current?.focus(); } };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", key); };
  }, [open]);
  return (
    <div className="menu" ref={box}>
      <button ref={button} type="button" className={open ? "lines x" : "lines"} onClick={() => setOpen(!open)}
        aria-expanded={open} aria-controls="menu" aria-label={open ? "Close menu" : "Open menu"}><i /><i /><i /></button>
      <nav id="menu" hidden={!open} aria-label="Menu">
        <Link href="/orders" onClick={close} aria-current={here("/orders")}><Row icon="orders">Browse orders</Row></Link>
        <Link href="/start" onClick={close} aria-current={here("/start")}><Row icon="run">Run an order</Row></Link>
        <a href="/#story" onClick={close}><Row icon="how">How it works</Row></a>
        <a href="/#questions" onClick={close}><Row icon="questions">Questions</Row></a>
        <hr />
        <button type="button" role="switch" aria-checked={night} onClick={change}><Row icon={night ? "sun" : "moon"}>Dark mode</Row><i className="switch" /></button>
        {me ? <button type="button" onClick={() => { setOpen(false); void signOut(); }}><Row icon="out">Sign out of this device</Row></button>
          : <button type="button" onClick={logIn}><Row icon="in">Log in</Row></button>}
      </nav>
    </div>
  );
}

export function Header() {
  const home = usePathname() === "/", mode = useMode();
  const { me, news } = useSession();
  return (
    <header>
      {home ? <a className="logo" href="#top"><Logo />Kachee</a> : <Link className="logo" href="/"><Logo />Kachee</Link>}
      <nav className="nav" aria-label="Main"><Links /></nav>
      <div className="side">
      <ModeButton {...mode} />
      {me
        ? <Link className="mine" href="/me" aria-label={news ? `${me.name}, you have news` : me.name}>
          <Flat id={me.look} /><span>{me.name}</span>{news && <i className="dot" />}
        </Link>
        : <a className="btn" href={home ? "#start" : "/#start"}>Sign up</a>}
      <Menu {...mode} />
      </div>
    </header>
  );
}
