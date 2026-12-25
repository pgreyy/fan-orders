"use client";
import { useRouter } from "next/navigation";
import { useCallback, useState, type ReactNode } from "react";
import { Cancelled, Say, api } from "../client/api";
import { useSession } from "../client/session";

/** Runs something that sends. Shows that it is working, then the result, and never leaves a dead button. */
export function useDoing() {
  const router = useRouter(), { say } = useSession();
  const [doing, setDoing] = useState<string | null>(null);
  const [error, setError] = useState("");
  const run = useCallback(async (work: (waiting: () => void) => Promise<unknown>, refresh = true): Promise<boolean> => {
    setError("");
    setDoing("Working on it");
    try {
      await work(() => setDoing("Still checking"));
      if (refresh) router.refresh();
      return true;
    } catch (e) {
      if (!(e instanceof Cancelled)) {
        if (!(e instanceof Say)) console.error(e);
        setError(e instanceof Say ? e.message : "That didn't go through. Try again.");
      }
      return false;
    } finally {
      setDoing(null);
    }
  }, [router]);
  return { doing, error, run, say, setError };
}
export type Doing = ReturnType<typeof useDoing>;

export function Do({ on, children, work, className = "btn red", disabled, money }: {
  on: Doing; children: ReactNode; work: (waiting: () => void) => Promise<unknown>; className?: string; disabled?: boolean; money?: boolean;
}) {
  const [mine, setMine] = useState(false);
  const busy = mine && on.doing;
  return (
    <>
      <button type="button" className={className} disabled={disabled || !!on.doing}
        onClick={async () => { setMine(true); await on.run(work); setMine(false); }}>
        {busy ? <><i className="spin" aria-hidden="true" />{on.doing}</> : children}
      </button>
      {money && <p className="small">Test version: play money, and waits of minutes instead of days.</p>}
    </>
  );
}
export function Problem({ on }: { on: Doing }) {
  const { currency } = useSession();
  return <><p className="problem" role="alert">{on.error}</p>
    {/test money first/.test(on.error) && <Do on={on} className="btn quiet" work={() => api("/api/faucet", "POST", { currency })}>Add test money</Do>}</>;
}

/** Lets the site read the order again after something changed on the chain. */
export const refreshOrder = (id: string) => api(`/api/orders/${id}/sync`, "POST").catch(() => {});
