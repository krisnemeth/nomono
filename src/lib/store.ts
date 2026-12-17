"use client";
import { useSyncExternalStore } from "react";

/** A small store that lives outside React, so audio and downloads carry on whatever is on screen. */
export function createStore<T extends object>(initial: T) {
  let state = initial;
  const subs = new Set<() => void>();
  const subscribe = (fn: () => void) => { subs.add(fn); return () => { subs.delete(fn); }; };
  return {
    get: () => state,
    set(patch: Partial<T>) { state = { ...state, ...patch }; subs.forEach((fn) => fn()); },
    /** `pick` must return the same value for the same state. */
    use: <R>(pick: (s: T) => R): R => useSyncExternalStore(subscribe, () => pick(state), () => pick(initial)),
  };
}

export const saved = {
  get<T>(key: string, fallback: T): T {
    try { return JSON.parse(localStorage.getItem(`nomono:${key}`) ?? "null") ?? fallback; } catch { return fallback; }
  },
  set(key: string, value: unknown) { try { localStorage.setItem(`nomono:${key}`, JSON.stringify(value)); } catch {} },
  clear() { try { for (const k of Object.keys(localStorage)) if (k.startsWith("nomono:") && k !== "nomono:theme") localStorage.removeItem(k); } catch {} },
};

/** One line at the bottom of the screen, gone after a few seconds. */
export const notice = createStore<{ text: string; n: number }>({ text: "", n: 0 });
let timer: ReturnType<typeof setTimeout>;
export function say(text: string) {
  clearTimeout(timer);
  notice.set({ text, n: notice.get().n + 1 });
  timer = setTimeout(() => notice.set({ text: "" }), 6000);
}
export const reason = (e: unknown) => (e instanceof Error && e.message) || "Something went wrong. Try again.";
