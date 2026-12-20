"use client";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { clock } from "@/lib/time";

/**
 * A channel of the player. Nothing moves in the audio until the finger is lifted.
 * A touch lands anywhere on the scale, not only on its pointer, and is followed with plain touch events:
 * Safari moves its own slider only from the thumb, and drops pointer events once it suspects a scroll.
 */
export function Rail({ name, middle, value, length, rate, onSeek }: {
  name: string; middle: string; value: number; length: number; rate: number; onSeek: (v: number) => void;
}) {
  const [held, setHeld] = useState<number | null>(null), box = useRef<HTMLDivElement>(null);
  const at = Math.min(held ?? value, length), max = Math.max(1, length);
  const latest = useRef({ max, onSeek });
  useEffect(() => { latest.current = { max, onSeek }; });
  const drop = () => { if (held !== null) { onSeek(held); setHeld(null); } };

  useEffect(() => {
    const el = box.current!, off = new AbortController(), o = { signal: off.signal, passive: false };
    let touch: number | null = null, mouse: number | null = null, last = 0;
    const under = (x: number) => { const r = el.getBoundingClientRect(); return (last = Math.round(Math.min(1, Math.max(0, (x - r.left) / r.width)) * latest.current.max)); };
    const finish = () => { setHeld(null); latest.current.onSeek(last); };
    const mine = (e: TouchEvent) => [...e.changedTouches].find((t) => t.identifier === touch);
    el.addEventListener("touchstart", (e) => {
      if (touch !== null) return;
      const t = e.changedTouches[0];
      touch = t.identifier;
      e.preventDefault();
      setHeld(under(t.clientX));
    }, o);
    el.addEventListener("touchmove", (e) => { const t = mine(e); if (!t) return; e.preventDefault(); setHeld(under(t.clientX)); }, o);
    el.addEventListener("touchend", (e) => { const t = mine(e); if (!t) return; touch = null; under(t.clientX); finish(); }, o);
    // Called off by the system, such as for a call: the spot reached so far still counts.
    el.addEventListener("touchcancel", (e) => { if (!mine(e)) return; touch = null; finish(); }, o);
    // A mouse or a pen. Touch already went through the handlers above.
    el.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "touch" || e.button !== 0) return;
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      mouse = e.pointerId;
      el.querySelector("input")?.focus({ preventScroll: true });
      setHeld(under(e.clientX));
    }, o);
    el.addEventListener("pointermove", (e) => { if (e.pointerId === mouse) setHeld(under(e.clientX)); }, o);
    el.addEventListener("pointerup", (e) => { if (e.pointerId !== mouse) return; mouse = null; under(e.clientX); finish(); }, o);
    el.addEventListener("pointercancel", (e) => { if (e.pointerId !== mouse) return; mouse = null; finish(); }, o);
    return () => off.abort();
  }, []);

  return (
    <div>
      <div ref={box} className="touch-none select-none">
        <input type="range" className="rail pointer-events-none" aria-label={name} aria-valuetext={`${clock(at)} of ${clock(length)}`} min={0} max={max} step={1} value={at}
          style={{ "--p": `${(at / max) * 100}%` } as CSSProperties}
          onChange={(e) => setHeld(Number(e.target.value))} onKeyUp={drop} onBlur={drop} />
      </div>
      <div className="digits -mt-0.5 flex justify-between text-[14px] text-soft">
        <span>{clock(at)}</span>
        <span className="font-sans tracking-normal">{middle}</span>
        <span><span className="sr-only">Left: </span>−{clock((length - at) / rate)}</span>
      </div>
    </div>
  );
}
