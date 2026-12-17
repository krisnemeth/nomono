/** Finds which series a book belongs to, and where in it, in Audible's public catalogue. Only the title and the author are sent. */
export type Place = { series: string; part: number | null };
type Product = { title?: string; authors?: { name: string }[] | null; series?: { title: string; sequence?: string }[] | null };

const SHOPS = ["com", "co.uk"];
const plain = (s: string) => s.normalize("NFKD").replace(/\p{M}/gu, "").replace(/['’]/g, "").toLowerCase();
const SMALL = new Set(["the", "a", "an", "and", "of", "in", "to", "book", "volume", "vol", "part", "novel", "unabridged", "edition"]);
const words = (s: string) => new Set((plain(s).match(/[\p{L}\p{N}]+/gu) ?? []).filter((w) => !SMALL.has(w) && !/^\d+$/.test(w)));
const inside = (a: Set<string>, b: Set<string>) => a.size > 0 && [...a].every((w) => b.has(w));
/** "03 - Mort (Unabridged)" is "Mort". */
const tidy = (title: string) => title.replace(/\s*[([][^)\]]*[)\]]/g, " ").replace(/^\s*\d+\s*[-.:_)]\s*/, "").replace(/[,:;-]?\s*\b(book|volume|vol\.?)\s*#?\d+(\.\d+)?\s*$/i, "").replace(/\s+/g, " ").trim() || title;

/** Other editions have a series of their own: "Harry Potter (Full-Cast Editions)". For us that's all Harry Potter. */
const bare = (name: string) => name.replace(/\s*\([^)]*\)\s*$/, "").trim();
/** A book can be in several: the series itself, a strand of it, and the world around it. The series itself wins. */
const rank = (s: { title: string; sequence?: string }) =>
  (Number.isNaN(parseFloat(s.sequence ?? "")) ? 4 : 0) + (/collection|sequence|universe|cosmere|wizarding world/i.test(s.title) ? 2 : 0) + (s.title.includes(":") ? 1 : 0);

/** The title says it itself: "Mistborn, Book 2: The Well of Ascension". */
function fromTitle(title: string): Place | null {
  const m = /^(.{2,}?)[\s,:;([-]+(?:book|volume|vol\.?|#)\s*#?(\d+(?:\.\d+)?)\b/i.exec(title);
  return m && { series: m[1].trim(), part: Number(m[2]) };
}

/** `null`: not in any series that could be found. Throws when the catalogue can't be reached, so it can be tried again. */
export async function findPlace(title: string, author: string): Promise<Place | null> {
  const name = tidy(title), short = name.split(/:| - /)[0].trim(), writer = author.split(/[,;&/]| and /)[0].trim();
  const surname = plain(writer).match(/[\p{L}]+/gu)?.at(-1);
  const tries = [[name, writer], ...(short !== name && short.length > 3 ? [[short, writer]] : []), ...(writer ? [[name, ""]] : [])];
  const mine = words(name);
  for (const [t, a] of tries) for (const shop of SHOPS) {
    const ask = new URLSearchParams({ title: t, num_results: "10", response_groups: "series,contributors,product_desc,product_attrs", ...(a && { author: a }) });
    const res = await fetch(`https://api.audible.${shop}/1.0/catalog/products?${ask}`, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`Audible answered ${res.status}`);
    const { products = [] } = (await res.json()) as { products?: Product[] };
    for (const p of products) {
      const theirs = words(tidy(p.title ?? ""));
      if (!inside(mine, theirs) && !inside(theirs, mine)) continue;
      // Without a matching author, only the very same title will do, and a long one if it's someone else's: files often name the reader instead.
      const same = inside(mine, theirs) && inside(theirs, mine), theirBook = surname && p.authors?.some((x) => plain(x.name).includes(surname));
      if (!theirBook && !(same && (!surname || mine.size > 2))) continue;
      const best = [...(p.series ?? [])].sort((x, y) => rank(x) - rank(y))[0], part = parseFloat(best?.sequence ?? "");
      if (best) return { series: bare(best.title), part: Number.isNaN(part) ? null : part };
    }
  }
  return fromTitle(title);
}
