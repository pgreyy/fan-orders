"use client";
import { useEffect, useId, useRef, type PointerEvent, type ReactNode } from "react";

/** A panel that slides up from the bottom on phones, and a small centred window on wider screens. It closes with the X, Escape, a tap outside or a swipe down, but stays while something is being sent. */
export function Sheet({ open, title, busy, onClose, children }: { open: boolean; title: string; busy?: boolean; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLDialogElement>(null), id = useId();
  const pull = useRef<{ y: number; at: number } | null>(null), outside = useRef(false);
  useEffect(() => {
    const sheet = box.current!;
    if (open && !sheet.open) {
      sheet.showModal();
      // On a very short screen the panel scrolls, and then only its top row can be pulled.
      sheet.style.touchAction = sheet.scrollHeight > sheet.clientHeight ? "" : "none";
    } else if (!open && sheet.open) sheet.close();
  }, [open]);
  const close = () => { if (!busy) box.current?.close(); };
  const beside = (e: { clientX: number; clientY: number; target: EventTarget }) => {
    const r = box.current!.getBoundingClientRect();
    return e.target === box.current && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom);
  };
  const move = (to: number | null) => {
    const { style } = box.current!;
    style.transition = to === null ? "" : "none";
    style.transform = to === null ? "" : `translateY(${to}px)`;
  };
  const down = (e: PointerEvent) => {
    outside.current = beside(e);
    if (outside.current || busy || e.pointerType === "mouse" || !e.isPrimary || !matchMedia("(max-width:767px)").matches) return;
    if (!(e.target as Element).closest("button,select")) pull.current = { y: e.clientY, at: e.timeStamp };
  };
  const drag = (e: PointerEvent) => {
    if (!pull.current) return;
    if (!box.current!.hasPointerCapture(e.pointerId)) box.current!.setPointerCapture(e.pointerId);
    move(Math.max(0, e.clientY - pull.current.y));
  };
  const drop = (e: PointerEvent, cancelled = false) => {
    const from = pull.current;
    if (!from) return;
    pull.current = null;
    const far = e.clientY - from.y, fast = far / Math.max(1, e.timeStamp - from.at);
    move(null);
    if (!cancelled && (far > 90 || (far > 24 && fast > .5))) close();
  };
  return (
    <dialog ref={box} className="card sheet" aria-labelledby={id} onClose={onClose} onCancel={(e) => { if (busy) e.preventDefault(); }}
      onPointerDown={down} onPointerMove={drag} onPointerUp={(e) => drop(e)} onPointerCancel={(e) => drop(e, true)}
      onClick={(e) => { if (outside.current && beside(e)) close(); }}>
      <div className="sheet-top"><h2 id={id}>{title}</h2>
        <button type="button" onClick={close} disabled={busy} aria-label="Close"><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /></svg></button></div>
      {children}
    </dialog>
  );
}
