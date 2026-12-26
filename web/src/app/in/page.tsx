import type { Metadata } from "next";
import { Flat } from "@/ui/Flat";
import { Arrive } from "./Arrive";

export const metadata: Metadata = { title: "Log in with Google", robots: { index: false } };

/** Where Google sends people back to. */
export default function In() {
  return <main className="page"><div className="wide empty"><Flat id="you" /><h1>Log in with Google</h1><Arrive /></div></main>;
}
