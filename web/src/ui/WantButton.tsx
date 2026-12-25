"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Cancelled, api } from "../client/api";
import { useSession } from "../client/session";
import { fansN, wantIt, type Tab } from "../landing/cards";

export function WantButton({ tab, id, count, on }: { tab: Tab; id: string; count: number; on: boolean }) {
  const router = useRouter(), { me, setMine, say } = useSession();
  const [state, setState] = useState({ count, on }), [busy, setBusy] = useState(false);
  const tap = async () => {
    if (!me) { sessionStorage.setItem("kachee-back", location.pathname + location.search); location.href = "/#start"; return; }
    const next = !state.on;
    setBusy(true);
    try {
      const { count: counted } = await api("/api/wants", "POST", { kind: tab === "soon" ? "release" : "wanted", id, on: next });
      setState({ count: counted, on: next });
      setMine(tab + id, next);
      if (next) say(tab === "soon" ? "We'll tell you when it opens." : "We'll tell you when someone runs it.");
      router.refresh();
    } catch (error) { if (!(error instanceof Cancelled)) say((error as Error).message); }
    setBusy(false);
  };
  return (
    <>
      <div className="price"><b>{fansN(state.count)}</b><span>{wantIt(state.count)}</span></div>
      <div className="act">
        <button className={`btn ${state.on ? "on" : "red"}`} type="button" aria-pressed={state.on} disabled={busy} onClick={tap}>
          {busy ? <><i className="spin" aria-hidden="true" />Working on it</> : state.on ? "On your list" : tab === "soon" ? "I want this" : "I want this too"}</button>
        {tab === "want" && <Link className="linkbtn" href={`/start?wanted=${id}`}>Run this order</Link>}
      </div>
    </>
  );
}
