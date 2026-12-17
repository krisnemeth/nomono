"use client";
import { useSyncExternalStore } from "react";

const never = () => () => {};
/** Safari on an iPhone or iPad. There, only an app on the Home Screen keeps its files for good. */
const inSafari = () => (navigator as Navigator & { standalone?: boolean }).standalone === false && navigator.maxTouchPoints > 1;

export function HomeHint({ className = "" }: { className?: string }) {
  if (!useSyncExternalStore(never, inSafari, () => false)) return null;
  return (
    <p className={`shape shape-sm bg-accent p-4 text-[15px] text-on ${className}`}>
      <strong>Put nomono on your Home Screen before adding books.</strong> Tap Share, then Add to Home Screen, and open it from there. In Safari, books are deleted after a week without use, and they don&apos;t move over to the Home Screen app.
    </p>
  );
}
