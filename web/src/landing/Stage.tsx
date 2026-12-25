"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { api } from "@/client/api";
import { useSession, type Stand } from "@/client/session";
import type { Currency } from "@/ui/money";
import type { Listed, Lists, Tab } from "./cards";

/** Starts the 3D table in the browser and takes it down again. The words are already in the page. */
export function Stage({ lists, all }: { lists: Lists; all: Listed[] }) {
  const router = useRouter(), session = useSession();
  const first = useRef({ lists, all }), now = useRef(session), running = useRef<{ update(next: object): void } | null>(null);
  now.current = session;

  useEffect(() => {
    let stop: (() => void) | undefined, gone = false;
    const s = () => now.current;
    /** After signing up, back to the order they came from. */
    const back = <T,>(me: T) => {
      const path = me && sessionStorage.getItem("kachee-back");
      sessionStorage.removeItem("kachee-back");
      if (path?.startsWith("/")) setTimeout(() => router.push(path), 1_400);
      return me;
    };
    import("./scene").then(({ mount }) => {
      if (gone) return;
      const { lists: copy, all: everything } = structuredClone(first.current);
      const end = mount(document.body, {
        lists: copy, all: everything, person: s().me, currency: s().currency, passkeys: s().passkeys,
        open: (path: string) => router.push(path),
        setCurrency: (code: Currency) => s().setCurrency(code),
        signUp: (stand: Stand) => s().signUp(stand).then(back),
        signIn: () => s().signIn().then(back),
        save: (stand: Stand) => s().save(stand),
        want: async (tab: Tab, id: string, on: boolean) => {
          try {
            await api("/api/wants", "POST", { kind: tab === "soon" ? "release" : "wanted", id, on });
            s().setMine(tab + id, on);
            return true;
          } catch { return false; }
        },
        ask: async (title: string) => {
          try {
            await api("/api/wanted", "POST", { title });
            router.push("/orders?tab=want");
          } catch (error) { s().say((error as Error).message); }
        },
      });
      stop = end;
      running.current = end as never;
    }).catch((error) => console.warn("The table didn't start", error));
    return () => { gone = true; running.current = null; stop?.(); };
  }, [router]);

  useEffect(() => {
    running.current?.update({ person: session.me, currency: session.currency, ...(session.me ? { mine: session.mine } : {}) });
  }, [session.me, session.currency, session.mine]);
  return null;
}
