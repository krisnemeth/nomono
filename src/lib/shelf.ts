import type { Book } from "./types";

export type Shelf = { name: string; books: Book[] };
const key = (series: string) => series.trim().toLowerCase().replace(/^the\s+/, "");
const { compare } = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

/** Every series with two or more books, A to Z, each from first to last. The books on their own come after. */
export function shelves(books: Book[]): Shelf[] {
  const all = new Map<string, Book[]>(), alone: Book[] = [];
  for (const b of books) if (b.series?.trim()) all.set(key(b.series), [...(all.get(key(b.series)) ?? []), b]); else alone.push(b);
  for (const [k, own] of all) if (own.length < 2) { alone.push(...own); all.delete(k); }
  const out = [...all].sort(([a], [b]) => compare(a, b)).map(([, own]) => ({
    name: own[0].series!.trim(),
    books: own.sort((a, b) => (a.part ?? Infinity) - (b.part ?? Infinity) || compare(a.title, b.title)),
  }));
  if (alone.length) out.push({ name: out.length ? "Other books" : "", books: alone.sort((a, b) => compare(a.title.replace(/^(the|an?)\s+/i, ""), b.title.replace(/^(the|an?)\s+/i, ""))) });
  return out;
}
