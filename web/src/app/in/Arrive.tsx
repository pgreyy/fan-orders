"use client";
import { useEffect, useState } from "react";
import { Say, api } from "@/client/api";
import { keepTrip, trip } from "@/client/who";

let running = false;
const go = (path: string, note?: string) => {
  keepTrip(null);
  if (note) sessionStorage.setItem("kachee-note", note);
  // "/" and "/#start" are the same page to the browser, but this page is another one, so it always loads.
  location.replace(path);
};

async function arrive() {
  const plan = trip(), back = plan?.back?.startsWith("/") && !plan.back.startsWith("//") ? plan.back : "/#start";
  const answer = new URLSearchParams(location.search), returning = answer.has("privy_oauth_code");
  // Opened by hand, closed at Google, or the back button.
  if (!plan || (plan.started && !returning)) return go(back);
  const google = await import("@/client/google");
  if (!(await google.arrived(returning))) {
    if (returning) return go(back, "Google didn't log you in. Try again.");
    keepTrip({ ...plan, started: true });
    return google.start();
  }
  const { person, address } = await google.enter();
  document.cookie = `kachee-person=${address}; path=/; max-age=${365 * 86_400}; samesite=lax${location.protocol === "https:" ? "; secure" : ""}`;
  if (person) return go(back, plan.kind === "up" ? "You already have a stand, so you're logged in." : undefined);
  if (!plan.stand) return go("/#start", "Your stand has no name yet. Pick one and sign up.");
  await api("/api/me", "POST", { ...plan.stand, currency: plan.currency });
  go(back);
}

export function Arrive() {
  const [problem, setProblem] = useState("");
  useEffect(() => {
    if (running) return;
    running = true;
    arrive().catch((error) => {
      if (!(error instanceof Say)) console.error(error);
      keepTrip(null);
      setProblem(error instanceof Say ? error.message : "That didn't go through. Try again.");
    });
  }, []);
  return problem ? <><p className="problem" role="alert">{problem}</p><a className="btn red" href="/#start">Go back</a></>
    : <p role="status"><i className="spin" aria-hidden="true" style={{ display: "inline-block", verticalAlign: "-3px" }} />Working on it</p>;
}
