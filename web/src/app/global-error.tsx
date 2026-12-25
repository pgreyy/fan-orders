"use client";
import { useLayoutEffect } from "react";
import { Flat } from "@/ui/Flat";
import { Logo } from "@/ui/Logo";
import { fonts } from "@/ui/fonts";
import "@/styles/design.css";
import "@/styles/pages.css";

/** Shown when the whole app stops, header included. It replaces the page, so it brings its own html and body. */
export default function Stopped() {
  useLayoutEffect(() => {
    let mode = "light";
    try { if (localStorage.getItem("kachee-mode") === "dark") mode = "dark"; } catch { /* Private windows may refuse. */ }
    document.documentElement.dataset.mode = mode;
  }, []);
  return (
    <html lang="en" className={fonts} suppressHydrationWarning>
      <body>
        <title>Kachee</title>
        <header><a className="logo" href="/"><Logo back="var(--page)" />Kachee</a></header>
        <main className="page"><div className="wide empty">
          <Flat id="parcel" empty />
          <h1>That didn&apos;t load</h1>
          <button type="button" className="btn red" onClick={() => location.reload()}>Try again</button>
          <a className="linkbtn" href="/orders">See what&apos;s open</a>
        </div></main>
      </body>
    </html>
  );
}
