"use client";
import { browserSupportsWebAuthn } from "@simplewebauthn/browser";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Currency } from "../ui/money";
import { Cancelled, Say, api } from "./api";
import { Confirm } from "./Confirm";
import { goToGoogle, usesGoogle } from "./who";
import { Google, Finger } from "../ui/SignIcons";

export interface Me { address: string; name: string; look: string }
export interface Stand { name: string; look: string }
interface Session {
  me: Me | null; currency: Currency; news: boolean; mine: Set<string>; passkeys: boolean;
  setCurrency(code: Currency): void;
  signUp(stand: Stand): Promise<Me | null>;
  /** Leaves for Google's own page, so nothing after it runs. */
  google(stand?: Stand): void;
  signIn(): Promise<Me | null>;
  save(stand: Stand): Promise<Me | null>;
  signOut(): Promise<void>;
  setMine(key: string, on: boolean): void;
  say(text: string): void;
}
const Context = createContext<Session>(null!);
export const useSession = () => useContext(Context);

const YEAR = 365 * 86_400;
const cookie = (name: string, value: string, age = YEAR) => {
  document.cookie = `${name}=${value}; path=/; max-age=${age}; samesite=lax${location.protocol === "https:" ? "; secure" : ""}`;
};
const quietly = async <T,>(call: () => Promise<T>): Promise<T | null> => {
  try { return await call(); } catch (error) { if (error instanceof Cancelled) return null; throw error; }
};

/** Ends a Google login here and on our server, so the next way in starts clean. */
async function forgetGoogle() {
  await (await import("./google")).leave();
  await api("/api/session", "DELETE").catch(() => {});
  cookie("kachee-person", "", 0);
}

/** After signing up or logging in, back to the order they came from. */
export function goBack<T>(me: T, open: (path: string) => void): T {
  const path = me && sessionStorage.getItem("kachee-back");
  sessionStorage.removeItem("kachee-back");
  if (path?.startsWith("/")) setTimeout(() => open(path), 1_400);
  return me;
}

export function SessionProvider({ person, chosen, children }: { person: Me | null; chosen: Currency; children: ReactNode }) {
  const router = useRouter(), path = usePathname();
  const [me, setMe] = useState(person);
  const [currency, setCode] = useState(chosen);
  const [news, setNews] = useState(false);
  const [mine, setMineSet] = useState<Set<string>>(new Set());
  const [passkeys, setPasskeys] = useState(true);
  const note = useRef<ReturnType<typeof setTimeout>>(undefined), left = useRef(false);
  const box = useRef<HTMLDialogElement>(null), chosenWay = useRef<((way: "google" | "finger" | null) => void) | null>(null);

  const say = useCallback((text: string) => {
    const box = document.getElementById("note");
    if (!box) return;
    box.textContent = text;
    box.classList.add("on");
    clearTimeout(note.current);
    note.current = setTimeout(() => box.classList.remove("on"), 4_200);
  }, []);

  useEffect(() => setMe(person), [person]);
  useEffect(() => setPasskeys(browserSupportsWebAuthn()), []);
  const setCurrency = useCallback((code: Currency) => {
    setCode(code);
    cookie("kachee-currency", code);
    router.refresh();
  }, [router]);

  const load = useCallback(async () => {
    const data = await api("/api/me").catch(() => null);
    if (!data?.person) return;
    setNews(data.unseen > 0);
    setMineSet(new Set(data.mine));
  }, []);

  /** After the browser is idle, picks up the account this device already has. */
  useEffect(() => {
    let live = true;
    load();
    const note = sessionStorage.getItem("kachee-note");
    if (note) { sessionStorage.removeItem("kachee-note"); say(note); }
    const start = async () => {
      if (path === "/in" || usesGoogle()) return;
      const { accountId } = await (await import("./account")).known();
      if (!live || left.current || !accountId || document.cookie.includes(`kachee-person=${accountId}`)) return;
      cookie("kachee-person", accountId);
      router.refresh();
    };
    const timer = setTimeout(() => start().catch(() => {}), 1_500);
    return () => { live = false; clearTimeout(timer); };
  }, [load, router]); // eslint-disable-line react-hooks/exhaustive-deps

  const enter = useCallback((next: Me) => {
    left.current = false;
    cookie("kachee-person", next.address);
    setMe(next);
    load();
    router.refresh();
    return next;
  }, [load, router]);

  const value = useMemo<Session>(() => ({
    me, currency, news, mine, passkeys, setCurrency,
    signUp: (stand) => quietly(async () => {
      const account = await import("./account");
      if (usesGoogle()) await forgetGoogle();
      // An account whose sign-up stopped halfway is finished instead of made twice.
      const { accountId } = await account.known();
      if (!accountId) await account.createAccount(stand.name);
      const { person: made } = await api("/api/me", "POST", { ...stand, currency });
      return enter(made);
    }),
    google: (stand) => goToGoogle(stand ? { kind: "up", stand, currency } : { kind: "in" }),
    signIn: () => quietly(async () => {
      const way = await new Promise<"google" | "finger" | null>((answer) => { chosenWay.current = answer; box.current?.showModal(); });
      box.current?.close();
      if (!way) return null;
      if (way === "google") { goToGoogle({ kind: "in" }); return null; }
      if (usesGoogle()) await forgetGoogle();
      const address = await (await import("./account")).findAccount();
      const { person: found } = await api(`/api/people?address=${address}`);
      if (!found) throw new Say("Your stand has no name yet. Pick one and sign up.");
      return enter(found);
    }),
    save: (stand) => quietly(async () => enter((await api("/api/me", "PUT", stand)).person)),
    signOut: async () => {
      left.current = true;
      if (usesGoogle()) await forgetGoogle();
      await (await import("./account")).forgetAccount();
      await api("/api/session", "DELETE").catch(() => {});
      cookie("kachee-person", "", 0);
      setMe(null); setNews(false); setMineSet(new Set());
      router.push("/");
      router.refresh();
    },
    setMine: (key, on) => setMineSet((old) => { const next = new Set(old); if (on) next.add(key); else next.delete(key); return next; }),
    say,
  }), [me, currency, news, mine, passkeys, setCurrency, enter, say, router]);
  const choose = (way: "google" | "finger" | null) => chosenWay.current?.(way);
  return (
    <Context value={value}>
      {children}
      <dialog ref={box} className="card ways" aria-labelledby="ways-title" onCancel={(e) => { e.preventDefault(); choose(null); }}>
        <h2 id="ways-title">Log in</h2>
        <button type="button" className="btn line" onClick={() => choose("google")}><Google />Continue with Google</button>
        {passkeys && <button type="button" className="btn line" onClick={() => choose("finger")}><Finger />Use fingerprint, face or screen lock</button>}
        <button type="button" className="linkbtn" onClick={() => choose(null)}>Not now</button>
      </dialog>
      <Confirm />
    </Context>
  );
}
