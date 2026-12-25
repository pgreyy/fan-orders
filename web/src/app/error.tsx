"use client";
import { Flat } from "@/ui/Flat";

export default function Failed({ reset }: { reset: () => void }) {
  return <main className="page"><div className="wide empty"><Flat id="parcel" empty /><h1>That didn&apos;t load</h1><button type="button" className="btn red" onClick={reset}>Try again</button></div></main>;
}
