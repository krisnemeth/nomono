"use client";
import { useSyncExternalStore } from "react";
import { applyTheme, THEME_IDS, THEMES, type ThemeId } from "@/lib/themes";

const watch = (fn: () => void) => {
  const o = new MutationObserver(fn);
  o.observe(document.documentElement, { attributeFilter: ["data-theme"] });
  return () => o.disconnect();
};

export function ThemePicker() {
  const now = useSyncExternalStore(watch, () => document.documentElement.dataset.theme as ThemeId, () => null);
  return (
    <fieldset>
      <legend className="mb-2 font-semibold">Theme</legend>
      <div className="grid grid-cols-2 gap-2">
        {THEME_IDS.map((id) => (
          <label key={id} data-theme={id} className="shape shape-sm relative flex min-h-14 cursor-pointer items-center gap-3 bg-desk px-3 text-[15px] leading-5 text-ink has-focus-visible:outline-2 has-focus-visible:-outline-offset-4">
            <input type="radio" name="theme" className="peer sr-only" checked={now === id} onChange={() => applyTheme(id)} />
            <span aria-hidden className="size-5 shrink-0 rounded-full border-2 border-ink peer-checked:border-[6px]" />
            <span className="flex-1">{THEMES[id].name}</span>
            <span aria-hidden className="flex h-6 w-3.5 flex-col"><i className="flex-1" style={{ background: "var(--left)" }} /><i className="flex-1" style={{ background: "var(--right)" }} /></span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
