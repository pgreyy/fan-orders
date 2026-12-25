"use client";
import { browserSupportsWebAuthn } from "@simplewebauthn/browser";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Currency } from "../ui/money";
import { Cancelled, Say, api } from "./api";

export interface Me { address: string; name: string; look: string }
export interface Stand { name: string; look: string }
interface Session {
  me: Me | null; currency: Currency; news: boolean; mine: Set<string>; passkeys: boolean;
  setCurrency(code: Currency): void;
  signUp(stand: Stand): Promise<Me | null>;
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

/** After signing up or logging in, back to the order they came from. */
export function goBack<T>(me: T, open: (path: string) => void): T {
  const path = me && sessionStorage.getItem("kachee-back");
  sessionStorage.removeItem("kachee-back");
  if (path?.startsWith("/")) setTimeout(() => open(path), 1_400);
  return me;
}

export function SessionProvider({ person, chosen, children }: { person: Me | null; chosen: Currency; children: ReactNode }) {
  const router = useRouter();
  const [me, setMe] = useState(person);
  const [currency, setCode] = useState(chosen);
  const [news, setNews] = useState(false);
  const [mine, setMineSet] = useState<Set<string>>(new Set());
  const [passkeys, setPasskeys] = useState(true);
  const note = useRef<ReturnType<typeof setTimeout>>(undefined), left = useRef(false);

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
    const start = async () => {
      const { accountId } = await (await import("./account")).known();
      if (!live || left.current || !accountId || document.cookie.includes(`kachee-person=${accountId}`)) return;
      cookie("kachee-person", accountId);
      router.refresh();
    };
    const timer = setTimeout(() => start().catch(() => {}), 1_500);
    return () => { live = false; clearTimeout(timer); };
  }, [load, router]);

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
      // An account whose sign-up stopped halfway is finished instead of made twice.
      const { accountId } = await account.known();
      if (!accountId) await account.createAccount(stand.name);
      const { person: made } = await api("/api/me", "POST", { ...stand, currency });
      return enter(made);
    }),
    signIn: () => quietly(async () => {
      const address = await (await import("./account")).findAccount();
      const { person: found } = await api(`/api/people?address=${address}`);
      if (!found) throw new Say("Your stand has no name yet. Pick one and sign up.");
      return enter(found);
    }),
    save: (stand) => quietly(async () => enter((await api("/api/me", "PUT", stand)).person)),
    signOut: async () => {
      left.current = true;
      await (await import("./account")).forgetAccount();
      await api("/api/session", "DELETE").catch(() => {});
      cookie("kachee-person", "", 0);
      setMe(null); setNews(false); setMineSet(new Set());
      router.push("/");
      router.refresh();
    },
    setMine: (key, on) => setMineSet((old) => { const next = new Set(old); if (on) next.add(key); else next.delete(key); return next; }),
    say: (text) => {
      const box = document.getElementById("note");
      if (!box) return;
      box.textContent = text;
      box.classList.add("on");
      clearTimeout(note.current);
      note.current = setTimeout(() => box.classList.remove("on"), 4_200);
    },
  }), [me, currency, news, mine, passkeys, setCurrency, enter, router]);
  return <Context value={value}>{children}</Context>;
}
