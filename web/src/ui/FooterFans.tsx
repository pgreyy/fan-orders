"use client";
import { useEffect, useRef } from "react";
import { bust } from "./flat";

/** Where each one stands behind the name, in percent of its width. */
const FANS = [["f27", 22.7, 11.6, 5], ["f5", 35.8, 14.6, 5], ["mina", 67, 12.4, 1.5], ["f24", 81, 14, 5]] as const;
/** The room inside a, c, e and e, so nobody shows through the letters. */
const HOLES = [[411, 82], [622, 90], [1053, 94], [1267, 94]];
const calm = () => matchMedia("(prefers-reduced-motion:reduce)").matches;

/** The name across the footer. Four fans come up from behind it once, and hop when tapped. */
export function FooterFans() {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const strip = box.current!;
    if (calm() || !("IntersectionObserver" in window)) return;
    strip.classList.add("wait");
    const seen = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      seen.disconnect();
      strip.classList.remove("wait");
      strip.querySelectorAll("button").forEach((fan, i) => fan.animate(
        [{ transform: "translateY(100%)" }, { transform: "translateY(-6%)", offset: .7 }, { transform: "none" }],
        { duration: 700, delay: i * 110, easing: "ease-out", fill: "backwards" }));
    }, { threshold: .45 });
    seen.observe(strip);
    return () => seen.disconnect();
  }, []);
  const hop = (fan: Element) => {
    if (!calm()) fan.animate([{ transform: "none" }, { transform: "translateY(-9%)" }, { transform: "none" }, { transform: "translateY(-3%)" }, { transform: "none" }],
      { duration: 520, easing: "ease-in-out" });
  };
  return (
    <div className="foot-name" ref={box}>
      {FANS.map(([id, left, width, top]) => (
        <button key={id} type="button" aria-label="Make this fan hop" style={{ left: `${left}%`, width: `${width}%`, top: `${top}%` }}
          onClick={(e) => hop(e.currentTarget.firstElementChild!)}><span dangerouslySetInnerHTML={{ __html: bust(id, `foot-${id}`) }} /></button>
      ))}
      <svg viewBox="0 0 1440 420" role="img" aria-label="Kachee">
        {HOLES.map(([x, r]) => <ellipse key={x} cx={x} cy="299" rx={r} ry="98" />)}
        {/* Cuts the fans off where the letters stand. */}
        <rect y="402" width="1440" height="18" fill="#0E1B4A" />
        <text x="66" y="402" textLength="1308" lengthAdjust="spacingAndGlyphs">Kachee</text>
      </svg>
    </div>
  );
}
