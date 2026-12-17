const two = (n: number) => String(n).padStart(2, "0");

/** 4:07:12, or 7:12 under an hour. */
export function clock(seconds: number) {
  const s = Math.max(0, Math.floor(seconds)), h = Math.floor(s / 3600);
  return `${h ? `${h}:${two(Math.floor(s / 60) % 60)}` : Math.floor(s / 60)}:${two(s % 60)}`;
}

/** 4 h 7 min */
export function span(seconds: number) {
  const m = Math.round(Math.max(0, seconds) / 60), h = Math.floor(m / 60);
  if (!m) return "under a minute";
  return [h && `${h} h`, m % 60 && `${m % 60} min`].filter(Boolean).join(" ");
}

export const gb = (bytes: number) => bytes < 1e9 ? `${Math.round(bytes / 1e6)} MB` : `${(bytes / 1e9).toFixed(bytes < 1e10 ? 2 : 1)} GB`;
export const rateText = (rate: number) => `${Number(rate.toFixed(2))}×`;
