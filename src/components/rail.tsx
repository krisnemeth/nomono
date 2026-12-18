"use client";
import { useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { clock } from "@/lib/time";

/**
 * A channel of the player. Nothing moves in the audio until the finger is lifted.
 * Touch lands anywhere on the scale, not only on the pointer: Safari moves its own slider only from the thumb, a few pixels wide here.
 */
export function Rail({ name, middle, value, length, rate, onSeek }: {
  name: string; middle: string; value: number; length: number; rate: number; onSeek: (v: number) => void;
}) {
  const [held, setHeld] = useState<number | null>(null), input = useRef<HTMLInputElement>(null), dragging = useRef<number | null>(null);
  const at = Math.min(held ?? value, length), max = Math.max(1, length);
  const drop = () => { if (held !== null) { onSeek(held); setHeld(null); } };
  const under = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return Math.round(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * max);
  };
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragging.current = e.pointerId;
    input.current?.focus({ preventScroll: true });
    setHeld(under(e));
  };
  const move = (e: PointerEvent<HTMLDivElement>) => { if (dragging.current === e.pointerId) setHeld(under(e)); };
  const up = (e: PointerEvent<HTMLDivElement>) => {
    if (dragging.current !== e.pointerId) return;
    dragging.current = null;
    const v = under(e);
    setHeld(null);
    onSeek(v);
  };
  return (
    <div>
      <div className="touch-none" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { dragging.current = null; setHeld(null); }}>
        <input ref={input} type="range" className="rail pointer-events-none" aria-label={name} aria-valuetext={`${clock(at)} of ${clock(length)}`} min={0} max={max} step={1} value={at}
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
