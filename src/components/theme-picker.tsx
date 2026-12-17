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
      <div className="grid grid-cols-3 gap-2">
        {THEME_IDS.map((id) => (
          <label key={id} className="cursor-pointer text-[15px] leading-5">
            <input type="radio" name="theme" className="peer sr-only" checked={now === id} onChange={() => applyTheme(id)} />
            <span aria-hidden data-theme={id} className="shape shape-sm grid h-20 place-items-center outline-offset-2 peer-checked:outline-2 peer-focus-visible:outline-4" style={{ background: "var(--surface)" }}><i className="play size-9" /></span>
            <span className="mt-2 block text-center peer-checked:font-semibold">{THEMES[id].name}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
