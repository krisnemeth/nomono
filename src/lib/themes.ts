export type ThemeId = "paper-light" | "paper-dark" | "cyber-light" | "cyber-dark";
type Theme = {
  name: string; dark: boolean; desk: string; sheet: string; ink: string; soft: string; line: string;
  /** what you press, and what is written on it */
  accent: string; on: string;
  /** the two channels of the player: chapter and book, and the groove they run in */
  left: string; right: string; groove: string;
  danger: string; radius: string; cut: string;
};

/** Paper is rounded and written on with a fountain pen. Cyber is cut at the corners and lit by warning yellow. */
export const THEMES: Record<ThemeId, Theme> = {
  "paper-light": { name: "Paper", dark: false, desk: "#ede4d3", sheet: "#f8f2e6", ink: "#2a251f", soft: "#675d50", line: "#d5c9b4", accent: "#2d4a7a", on: "#f8f2e6", left: "#2d4a7a", right: "#a34a32", groove: "#d5c9b4", danger: "#9c2f1f", radius: "14px", cut: "0px" },
  "paper-dark": { name: "Paper, lights off", dark: true, desk: "#1b1814", sheet: "#27231d", ink: "#ede3d0", soft: "#ab9f8b", line: "#40392f", accent: "#b0c5ea", on: "#1b1814", left: "#b0c5ea", right: "#e39a7e", groove: "#40392f", danger: "#f0937d", radius: "14px", cut: "0px" },
  "cyber-light": { name: "Cyber, day", dark: false, desk: "#d9dfe2", sheet: "#edf1f2", ink: "#0f1317", soft: "#48535b", line: "#b1bbc1", accent: "#f7e600", on: "#0f1317", left: "#f7e600", right: "#ff2f7e", groove: "#0f1317", danger: "#b8003f", radius: "0px", cut: "12px" },
  "cyber-dark": { name: "Cyber, night", dark: true, desk: "#07090c", sheet: "#12171c", ink: "#e6f1f3", soft: "#8d9ca4", line: "#2a343c", accent: "#f7e600", on: "#07090c", left: "#f7e600", right: "#25dbe6", groove: "#2a343c", danger: "#ff5c7f", radius: "0px", cut: "12px" },
};
export const THEME_IDS = Object.keys(THEMES) as ThemeId[];

export const themeCss = THEME_IDS.map((id) => {
  const { name: _name, dark, ...v } = THEMES[id];
  return `${id === "paper-light" ? ":root," : ""}[data-theme="${id}"]{color-scheme:${dark ? "dark" : "light"};${Object.entries(v).map(([k, c]) => `--${k}:${c}`).join(";")}}`;
}).join("\n");

const desks = JSON.stringify(Object.fromEntries(THEME_IDS.map((id) => [id, THEMES[id].desk])));
/** Runs before first paint, so a saved theme never flashes another one. Until one is chosen, it's paper, light or dark like the device. */
export const themeScript = `(function(){var c=${desks},t;try{t=JSON.parse(localStorage.getItem("nomono:theme"))}catch(e){}
if(!c[t])t=matchMedia("(prefers-color-scheme: dark)").matches?"paper-dark":"paper-light";document.documentElement.dataset.theme=t;
var m=document.createElement("meta");m.name="theme-color";m.content=c[t];document.head.appendChild(m)})()`;

export function applyTheme(id: ThemeId) {
  document.documentElement.dataset.theme = id;
  try { localStorage.setItem("nomono:theme", JSON.stringify(id)); } catch {}
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.remove());
  document.head.append(Object.assign(document.createElement("meta"), { name: "theme-color", content: THEMES[id].desk }));
}
