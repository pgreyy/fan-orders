"use client";
import { proveItsMe } from "@/client/api";
import { Do, Problem, useDoing } from "@/ui/Do";

/** Private pages open after a fingerprint. */
export function ItsMe() {
  const on = useDoing();
  return <div className="act"><Do on={on} work={() => proveItsMe()}>Confirm it&apos;s you</Do><Problem on={on} /></div>;
}
