"use client";
import { BroadcastIcon, CheckIcon, CloudSlashIcon, ImageIcon, TrashIcon, XIcon } from "@phosphor-icons/react";
import { useState, type FormEvent } from "react";
import { dropCloud, editBook, inCloud, saveProgress } from "@/lib/library";
import { eject, player, stream } from "@/lib/player";
import { downloads, useAway } from "@/lib/downloads";
import { removeForGood } from "@/lib/remove";
import { reason } from "@/lib/store";
import { gb, span } from "@/lib/time";
import type { Book } from "@/lib/types";
import { shrink } from "@/lib/upload";
import { Cover } from "./cover";
import { DeviceButton } from "./device-button";
import { Dialog } from "./dialog";
import { readSeries, SeriesFields } from "./series-fields";

export function BookDialog({ book, onClose }: { book: Book; onClose: () => void }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [sure, setSure] = useState(false), [solo, setSolo] = useState(false);
  const [art, setArt] = useState<{ blob: Blob; url: string } | null>(null);
  const done = book.progress?.finished ?? false, away = useAway(book.id), here = downloads.use((s) => s.books[book.id]?.state === "done");

  const attempt = async (work: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try { await work(); onClose(); } catch (e) { setError(reason(e)); setBusy(false); }
  };
  const save = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget), get = (k: string) => String(d.get(k)).trim();
    const title = get("title"), author = get("author"), { series, part } = readSeries(d);
    // A better title may well find the series that the old one didn't.
    const again = !series && !book.series && (title !== book.title || author !== book.author);
    void attempt(() => editBook(book.id, { title, author, narrator: get("narrator"), series: again ? null : series, part }, art?.blob ?? null));
  };
  const pick = async (file?: File) => {
    const blob = file && (await shrink(file));
    if (blob) setArt({ blob, url: URL.createObjectURL(blob) }); else if (file) setError("That picture can't be used. Try a JPEG or PNG.");
  };
  return (
    <Dialog onClose={onClose} label={book.title}>
      <div className="p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-[22px]">{book.title}</h2>
            <p className="mt-1 text-[15px] text-soft">{span(book.duration)}, {gb(book.size)}</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="tap -mt-2 -mr-2"><XIcon size={22} weight="bold" aria-hidden /></button>
        </div>
        <div className="mt-5 grid gap-2">
          <DeviceButton book={book} />
          {here && inCloud(book) && (solo ? (
            <div className="border-y border-line py-4">
              <p className="mb-3">This deletes the copy in the cloud and frees {gb(book.size)} there. This device then has the only one, so keep your original file.</p>
              <div className="flex gap-2">
                <button className="btn btn-calm shape shape-sm flex-1" onClick={() => setSolo(false)}>Cancel</button>
                <button disabled={busy} className="btn btn-danger shape shape-sm flex-1" onClick={() => void attempt(() => dropCloud(book))}>Delete cloud copy</button>
              </div>
            </div>
          ) : <button className="btn btn-calm shape shape-sm" onClick={() => setSolo(true)}><CloudSlashIcon size={20} weight="bold" aria-hidden />Keep on this device only</button>)}
          {away && inCloud(book) && <button className="btn btn-calm shape shape-sm" onClick={() => { stream(book); onClose(); }}><BroadcastIcon size={20} weight="bold" aria-hidden />Stream without downloading</button>}
          <button className="btn btn-calm shape shape-sm" onClick={() => {
            if (player.get().bookId === book.id) eject();
            saveProgress(book.id, done ? 0 : book.duration, { finished: !done, send: true });
            onClose();
          }}><CheckIcon size={20} weight="bold" aria-hidden />{done ? "Mark as not finished" : "Mark as finished"}</button>
        </div>
        <form onSubmit={save} className="mt-6 space-y-3 border-t border-line pt-5">
          <label className="flex cursor-pointer items-center gap-4 has-focus-visible:outline-2 has-focus-visible:outline-offset-4">
            <Cover book={book} src={art?.url} className="shape-sm w-20" />
            <span className="flex items-center gap-2 font-semibold"><ImageIcon size={20} weight="bold" aria-hidden />Change cover</span>
            <input type="file" accept="image/*" className="sr-only" onChange={(e) => void pick(e.target.files?.[0])} />
          </label>
          <label className="block">Title<input name="title" required maxLength={300} defaultValue={book.title} className="field mt-1" /></label>
          <label className="block">Author<input name="author" maxLength={300} defaultValue={book.author} className="field mt-1" /></label>
          <label className="block">Read by<input name="narrator" maxLength={300} defaultValue={book.narrator} className="field mt-1" /></label>
          <SeriesFields series={book.series} part={book.part} />
          {error && <p role="alert" className="font-semibold text-danger">{error}</p>}
          <button disabled={busy} className="btn btn-main shape w-full">Save details</button>
        </form>
        <div className="mt-5 border-t border-line pt-5">
          {sure ? (
            <>
              <p className="mb-3">This deletes the audio, your place and your bookmarks, on every device. {inCloud(book) && "To only free up space here, offload it instead."}</p>
              <div className="flex gap-2">
                <button className="btn btn-calm shape shape-sm flex-1" onClick={() => setSure(false)}>Keep it</button>
                <button disabled={busy} className="btn btn-danger shape shape-sm flex-1" onClick={() => void attempt(() => removeForGood(book))}>Delete for good</button>
              </div>
            </>
          ) : <button className="btn -ml-4 text-danger" onClick={() => setSure(true)}><TrashIcon size={20} weight="bold" aria-hidden />Delete from library</button>}
        </div>
      </div>
    </Dialog>
  );
}
