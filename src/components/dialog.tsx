"use client";
import { useEffect, useRef, type ReactNode } from "react";

/** Pull it down to put it away. Lets go of the drag when the finger started on a slider, or on something scrolled down. */
function swipeDown(d: HTMLDialogElement) {
  let from: { x: number; y: number } | null = null, dragging = false, last = { y: 0, t: 0 }, speed = 0;
  const start = (target: EventTarget | null, x: number, y: number) => {
    const el = target as Element | null, box = el?.closest("[data-scroll]") ?? d;
    from = el?.closest?.("dialog") === d && !el.closest("input, textarea, .touch-none") && box.scrollTop <= 0 && d.scrollTop <= 0 ? { x, y } : null;
    dragging = false; speed = 0; last = { y, t: performance.now() };
  };
  const move = (x: number, y: number) => {
    if (!from) return false;
    const dy = y - from.y, dx = Math.abs(x - from.x);
    if (!dragging) {
      if (Math.max(Math.abs(dy), dx) < 8) return false;
      if (dy < dx) { from = null; return false; }
      dragging = true;
      d.dataset.drag = "";
    }
    const t = performance.now();
    if (t > last.t) speed = speed * .4 + ((y - last.y) / (t - last.t)) * .6;
    last = { y, t };
    d.style.translate = `0 ${Math.max(0, dy)}px`;
    return true;
  };
  const end = (cancelled = false) => {
    if (dragging && from) {
      // Holding still before letting go means staying.
      const idle = performance.now() - last.t > 90, far = last.y - from.y;
      const away = !cancelled && far > 0 && (far > d.offsetHeight * .28 || (!idle && speed > .5));
      delete d.dataset.drag;
      d.getBoundingClientRect();
      if (away) d.close();
      d.style.translate = "";
    }
    const was = dragging;
    from = null; dragging = false;
    return was;
  };
  const off = new AbortController(), o = { signal: off.signal };
  d.addEventListener("touchstart", (e) => { if (e.touches.length === 1) start(e.target, e.touches[0].clientX, e.touches[0].clientY); else end(true); }, { ...o, passive: true });
  d.addEventListener("touchmove", (e) => { if (move(e.touches[0].clientX, e.touches[0].clientY) && e.cancelable) e.preventDefault(); }, { ...o, passive: false });
  d.addEventListener("touchend", () => end(), o);
  d.addEventListener("touchcancel", () => end(true), o);
  // The same with a mouse. The click that follows a drag isn't meant for the button under it.
  d.addEventListener("pointerdown", (e) => { if (e.pointerType === "mouse" && e.button === 0) start(e.target, e.clientX, e.clientY); }, o);
  window.addEventListener("pointermove", (e: PointerEvent) => { if (e.pointerType === "mouse") move(e.clientX, e.clientY); }, o);
  window.addEventListener("pointerup", (e: PointerEvent) => {
    if (e.pointerType !== "mouse" || !end()) return;
    const eat = (c: Event) => { c.stopPropagation(); c.preventDefault(); };
    addEventListener("click", eat, { capture: true, once: true });
    setTimeout(() => removeEventListener("click", eat, { capture: true }));
  }, o);
  return () => off.abort();
}

/** The browser's own modal: it holds the focus, closes on Escape, and makes the rest of the page inert. */
export function Dialog({ open = true, onClose, label, className = "box shape", swipe = false, children }: {
  open?: boolean; onClose: () => void; label: string; className?: string; swipe?: boolean; children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  useEffect(() => (swipe ? swipeDown(ref.current!) : undefined), [swipe]);
  return (
    <dialog ref={ref} aria-label={label} className={className} onClose={(e) => { if (e.target === e.currentTarget) onClose(); }}
      onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
      {children}
    </dialog>
  );
}
