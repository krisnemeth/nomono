"use client";
import { useState, type CSSProperties } from "react";
import { clock } from "@/lib/time";

/** One channel of the player. Nothing moves in the audio until the thumb is let go. */
export function Rail({ name, value, length, colour, thin, rate, onSeek }: {
  name: string; value: number; length: number; colour: string; thin?: boolean; rate: number; onSeek: (v: number) => void;
}) {
  const [held, setHeld] = useState<number | null>(null);
  const at = Math.min(held ?? value, length);
  const drop = () => { if (held !== null) { onSeek(held); setHeld(null); } };
  return (
    <div>
      <input type="range" className="rail" aria-label={name} aria-valuetext={`${clock(at)} of ${clock(length)}`} min={0} max={Math.max(1, length)} step={1} value={at}
        style={{ "--c": colour, "--p": `${(at / Math.max(1, length)) * 100}%`, "--h": thin ? "6px" : "14px" } as CSSProperties}
        onChange={(e) => setHeld(Number(e.target.value))} onPointerUp={drop} onKeyUp={drop} onBlur={drop} onPointerCancel={() => setHeld(null)} />
      <div className="digits -mt-0.5 flex justify-between text-[14px] text-soft">
        <span>{clock(at)}</span>
        <span className="font-sans tracking-normal">{name}</span>
        <span><span className="sr-only">Left: </span>−{clock((length - at) / rate)}</span>
      </div>
    </div>
  );
}
