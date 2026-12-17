"use client";
import { useState } from "react";
import { downloads } from "@/lib/downloads";
import { dropCloud, inCloud, library } from "@/lib/library";
import { removeForGood } from "@/lib/remove";
import { reason } from "@/lib/store";
import { gb, span } from "@/lib/time";
import type { Book } from "@/lib/types";
import { uploads } from "@/lib/upload";
import { Cover } from "./cover";

type Row = { id: string; title: string; size: number; note: string; book?: Book };
const heard = (b: Book) => b.progress?.finished ? "finished" : b.progress?.position ? `${span(b.duration - b.progress.position)} left` : "not started";

/** Everything that takes up room in the cloud, each with its own delete. Finished books first, then the largest. */
export function StorageList() {
  const data = library.use((s) => s.data), running = uploads.use((s) => s.running), here = downloads.use((s) => s.books);
  const [sure, setSure] = useState<string | null>(null), [busy, setBusy] = useState<string | null>(null), [error, setError] = useState("");
  if (!data) return null;
  const done = (b: Book) => Number(b.progress?.finished ?? false);
  const rows: Row[] = [
    ...(data.unfinished ?? []).filter((u) => !running.some((r) => r.bookId === u.id)).map((u) => ({ ...u, note: "upload didn't finish" })),
    ...data.books.filter(inCloud).sort((a, b) => done(b) - done(a) || b.size - a.size).map((b) => ({ id: b.id, title: b.title, size: b.size, note: heard(b), book: b })),
  ];
  const remove = async (row: Row, keep = false) => {
    setBusy(row.id);
    setError("");
    try { await (keep && row.book ? dropCloud(row.book) : removeForGood(row)); setSure(null); } catch (e) { setError(reason(e)); }
    setBusy(null);
  };
  if (!rows.length) return <p className="text-[15px] text-soft">No books in the cloud.</p>;
  return (
    <>
      <ul className="divide-y divide-line border-y border-line">
        {rows.map((r) => (
          <li key={r.id} className="py-2.5">
            <div className="flex items-center gap-3">
              <Cover book={r.book ?? { title: r.title, author: "" }} className="shape-sm w-12 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{r.title}</p>
                <p className="text-[15px] text-soft">{gb(r.size)}, {r.note}</p>
              </div>
              {sure !== r.id && <button type="button" disabled={!!busy} aria-label={`Delete ${r.title}`} className="btn px-3 text-danger" onClick={() => { setSure(r.id); setError(""); }}>Delete</button>}
            </div>
            {sure === r.id && (
              <div className="mt-2">
                <p className="text-[15px]">{r.book ? "Deletes the audio, your place and your bookmarks, on every device." : "If it's still uploading on another device, it stops there."}</p>
                <div className="mt-2 flex gap-2">
                  <button type="button" disabled={!!busy} className="btn btn-calm shape shape-sm flex-1" onClick={() => setSure(null)}>Keep it</button>
                  <button type="button" disabled={!!busy} className="btn btn-danger shape shape-sm flex-1" onClick={() => void remove(r)}>{busy === r.id ? "Deleting" : "Delete for good"}</button>
                </div>
                {r.book && here[r.id]?.state === "done" && <button type="button" disabled={!!busy} className="btn btn-calm shape shape-sm mt-2 w-full" onClick={() => void remove(r, true)}>Keep it on this device only</button>}
              </div>
            )}
          </li>
        ))}
      </ul>
      {error && <p role="alert" className="mt-3 font-semibold text-danger">{error}</p>}
    </>
  );
}
