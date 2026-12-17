"use client";
import { BooksIcon, GearSixIcon } from "@phosphor-icons/react";
import { player } from "@/lib/player";
import type { Book } from "@/lib/types";
import { Cover } from "./cover";
import { PlayButton } from "./player-view";

/** Blur that deepens towards the edge of the screen: the books melt away under the bar instead of being cut off. */
function Glass() {
  return (
    <div aria-hidden className="glass pointer-events-none fixed inset-x-0 bottom-0 z-10">
      {[[1.5, 0, 22], [4, 14, 38], [10, 30, 60]].map(([blur, from, full]) => {
        const mask = `linear-gradient(to bottom, transparent ${from}%, #000 ${full}%)`;
        return <i key={blur} className="absolute inset-0" style={{ backdropFilter: `blur(${blur}px)`, WebkitBackdropFilter: `blur(${blur}px)`, maskImage: mask, WebkitMaskImage: mask }} />;
      })}
      <i className="absolute inset-0" style={{ background: "linear-gradient(to bottom, transparent 4%, color-mix(in srgb, var(--desk) 78%, transparent) 38%, color-mix(in srgb, var(--desk) 94%, transparent) 70%)" }} />
    </div>
  );
}

/** The library, the book played last, and the settings. Always there, under the thumb. */
export function BottomBar({ book, ready, onLibrary, onPlayer, onSettings }: {
  book: Book | undefined; ready: boolean; onLibrary: () => void; onPlayer: () => void; onSettings: () => void;
}) {
  const error = player.use((s) => s.error);
  return (
    <>
      <Glass />
      <div className="fixed inset-x-4 bottom-(--bar-foot) z-20 mx-auto flex max-w-[480px] gap-2">
        <button onClick={onLibrary} aria-label="Library" aria-current="page" className="key"><BooksIcon size={26} weight="bold" aria-hidden /></button>
        <section aria-label="Last played" className="bar">
          {book ? (
            <>
              <button onClick={onPlayer} className="flex min-w-0 flex-1 items-center gap-2.5 rounded-full text-left">
                {book.cover
                  ? <Cover book={book} className="w-11 shrink-0 rounded-full" />
                  : <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-sheet text-[20px] font-bold text-ink">{[...book.title.trim()][0]?.toUpperCase()}</span>}
                <span className="min-w-0 flex-1 truncate text-[15px] font-semibold"><span className="sr-only">Open the player: </span>{error ? <span role="alert">{error}</span> : book.title}</span>
              </button>
              <PlayButton book={book} size={44} />
            </>
          ) : <p className="flex-1 text-center text-[15px]">{ready ? "Nothing played yet" : ""}</p>}
        </section>
        <button onClick={onSettings} disabled={!ready} aria-label="Settings" className="key"><GearSixIcon size={26} weight="bold" aria-hidden /></button>
      </div>
    </>
  );
}
