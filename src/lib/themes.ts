export type ThemeId = "aluminium" | "clear" | "dark";
type Theme = {
  name: string; dark: boolean; desk: string; sheet: string; ink: string; soft: string; line: string;
  /** the main button, and what is written on it */
  accent: string; on: string;
  /** how far you are, and the groove it runs in */
  mark: string; groove: string;
  /** the one coloured key */
  play: string; "play-ink": string;
  /** the bottom bar's two round keys, and the part between them that holds the last book */
  key: string; "key-ink": string; bar: string; "bar-ink": string;
  danger: string; radius: string;
  /** what the whole thing is made of */
  surface: string;
};

/**
 * Aluminium: after Dieter Rams's work for Braun. Metal, off-white and black. Braun gave every colour one job,
 * so there is one here too: blood orange is playing, and where you are.
 * Clear: a Game Boy Advance SP in see-through grape. Matte black keys, black print on frosted
 * glass, the works behind it, and the pink of Gengar's eyes for how far you are.
 * Dark: a rugged outdoor speaker. Powder-coated dark green, black print (low in
 * contrast, on purpose), black knurled knobs, hex bolts, and one acid yellow key.
 */
export const THEMES: Record<ThemeId, Theme> = {
  aluminium: {
    name: "Aluminium", dark: false, desk: "#d6d8d7", sheet: "#f1f0ec", ink: "#1d1e1e", soft: "#4d5050", line: "#c6c7c3", accent: "#2a2b2b", on: "#f4f3ef",
    mark: "#d2451e", groove: "#b3b6b5", play: "#d2451e", "play-ink": "#fff", key: "#f1f0ec", "key-ink": "#1d1e1e", bar: "#e4e5e2", "bar-ink": "#1d1e1e", danger: "#a3211a", radius: "5px",
    surface: "linear-gradient(160deg, rgb(255 255 255 / .5), transparent 45%, rgb(0 0 0 / .09)), url(/surfaces/metal.png) 0 0 / 256px, #d6d8d7",
  },
  clear: {
    name: "See-through", dark: false, desk: "#25105f", sheet: "#a08ddb", ink: "#121017", soft: "#121017", line: "rgb(18 16 23 / .22)", accent: "#121017", on: "#d3c6fa",
    mark: "#ff4d88", groove: "rgb(18 16 23 / .6)", play: "#121017", "play-ink": "#d3c6fa", key: "#121017", "key-ink": "#d3c6fa", bar: "rgb(164 145 222 / .82)", "bar-ink": "#121017", danger: "#6e0022", radius: "16px",
    // Tinted plastic, lit from the middle, over a circuit board already coloured the same purple.
    surface: "radial-gradient(90% 60% at 50% 50%, rgb(66 34 156 / .4), rgb(36 16 100 / .68) 65%, rgb(26 11 74 / .82)), url(/surfaces/board.webp) 50% 50% / cover, #25105f",
  },
  dark: {
    name: "Rugged", dark: false, desk: "#3c4630", sheet: "#5b6948", ink: "#080907", soft: "#080907", line: "rgb(8 9 7 / .35)", accent: "#131512", on: "#c9d2a8",
    mark: "#eadf22", groove: "rgb(8 9 7 / .65)", play: "#eadf22", "play-ink": "#080907", key: "#171916", "key-ink": "#c9d2a8", bar: "#131512", "bar-ink": "#c9d2a8", danger: "#ffb3a0", radius: "14px",
    surface: "linear-gradient(170deg, rgb(255 255 240 / .07), transparent 40%, rgb(0 0 0 / .12)), url(/surfaces/coat.png) 0 0 / 256px, #3c4630",
  },
};
export const THEME_IDS = Object.keys(THEMES) as ThemeId[];
const FIRST: ThemeId = "aluminium";

export const themeCss = THEME_IDS.map((id) => {
  const { name: _name, dark, ...v } = THEMES[id];
  return `${id === FIRST ? ":root," : ""}[data-theme="${id}"]{color-scheme:${dark ? "dark" : "light"};${Object.entries(v).map(([k, c]) => `--${k}:${c}`).join(";")}}`;
}).join("\n");

const desks = JSON.stringify(Object.fromEntries(THEME_IDS.map((id) => [id, THEMES[id].desk])));
/** Runs before first paint, so a saved theme never flashes another one. A theme that no longer exists becomes the first. */
export const themeScript = `(function(){var c=${desks},t;try{t=JSON.parse(localStorage.getItem("nomono:theme"))}catch(e){}
if(!c[t])t="${FIRST}";document.documentElement.dataset.theme=t;
var m=document.createElement("meta");m.name="theme-color";m.content=c[t];document.head.appendChild(m)})()`;

export function applyTheme(id: ThemeId) {
  document.documentElement.dataset.theme = id;
  try { localStorage.setItem("nomono:theme", JSON.stringify(id)); } catch {}
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.remove());
  document.head.append(Object.assign(document.createElement("meta"), { name: "theme-color", content: THEMES[id].desk }));
}
