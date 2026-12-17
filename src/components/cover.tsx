import type { Book } from "@/lib/types";

/** The book's own picture, or its title set on a plain cover. Decorative: the title always stands beside it. */
export function Cover({ book, src, className = "" }: { book: Pick<Book, "title" | "author"> & { id?: string; cover?: string | null }; src?: string | null; className?: string }) {
  const url = src ?? (book.cover ? `/api/books/${book.id}/cover?v=${book.cover}` : null);
  return (
    <span aria-hidden className={`shape @container relative block aspect-square overflow-hidden bg-ink text-sheet ${className}`}>
      {url
        // eslint-disable-next-line @next/next/no-img-element -- private, already small, and cached for offline use
        ? <img src={url} alt="" draggable={false} className="absolute inset-0 size-full object-cover" />
        : <span className="absolute inset-0 flex flex-col justify-between p-[9cqw] text-left leading-tight">
            <span className="line-clamp-4 text-[11cqw] font-semibold tracking-tight text-balance">{book.title}</span>
            <span className="truncate text-[6.5cqw]">{book.author}</span>
          </span>}
    </span>
  );
}
