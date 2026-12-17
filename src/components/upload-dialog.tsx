"use client";
import { useState, type FormEvent } from "react";
import { downloads } from "@/lib/downloads";
import { saved } from "@/lib/store";
import { gb, span } from "@/lib/time";
import { closeDrafts, enqueue, leaveOut, uploads, type Where } from "@/lib/upload";
import { Cover } from "./cover";
import { Dialog } from "./dialog";
import { HomeHint } from "./home-hint";
import { readSeries, SeriesFields } from "./series-fields";
import { StorageList } from "./storage-list";

/** No series given: null, so it gets looked up. A number given by hand is kept either way. */
const named = (d: FormData, id: string) => { const { series, part } = readSeries(d, id); return { series: series || null, part }; };

/** What was found in the files, to put right before it goes up. */
export function UploadDialog({ room, limit }: { room: number; limit: number }) {
  const drafts = uploads.use((s) => s.drafts), skipped = uploads.use((s) => s.skipped);
  const able = downloads.use((s) => s.able), [picked, setPicked] = useState<Where | null>(null);
  if (!drafts.length && !skipped.length) return null;
  const fresh = drafts.filter((d) => !d.match), where: Where = able ? picked ?? saved.get<Where>("where", "device") : "cloud";
  const all = drafts.reduce((n, d) => n + d.size, 0), size = fresh.reduce((n, d) => n + d.size, 0), tight = where === "cloud" && size > room;
  const choose = (w: Where) => { setPicked(w); saved.set("where", w); };
  const start = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget), get = (k: string) => String(d.get(k) ?? "").trim();
    enqueue(drafts.map((x) => ({ ...x, title: get(`t${x.id}`) || x.title, author: get(`a${x.id}`), narrator: get(`n${x.id}`), ...named(d, x.id) })), where);
  };
  return (
    <Dialog onClose={closeDrafts} label="Add to your library">
      <form onSubmit={start} className="p-5 sm:p-6">
        <h2 className="text-[22px]">{drafts.length > 1 ? `${drafts.length} books to add` : drafts.length ? "Check the details" : "Nothing to add"}</h2>
        {drafts.map((d) => (
          <div key={d.id} className="mt-5 border-t border-line pt-5">
            <div className="flex items-center gap-4">
              <Cover book={d} src={d.coverUrl} className="shape-sm w-20 shrink-0" />
              <p className="min-w-0 flex-1 text-[15px] text-soft">{span(d.files.reduce((n, f) => n + f.duration, 0))}, {gb(d.size)}<br />
                {[d.files.length > 1 && `${d.files.length} files`, d.chapters.length > 1 ? `${d.chapters.length} chapters` : "no chapter marks"].filter(Boolean).join(", ")}</p>
              {drafts.length > 1 && <button type="button" aria-label={`Leave out ${d.title}`} className="btn btn-calm shape shape-sm shrink-0" onClick={() => leaveOut(d.id)}>Leave out</button>}
            </div>
            {d.match ? <p className="mt-4"><strong>{d.match.title}</strong> is already in your library. Its file goes onto this device, and your place and bookmarks stay.</p> : <div className="mt-4 space-y-3">
              <label className="block">Title<input name={`t${d.id}`} required maxLength={300} defaultValue={d.title} className="field mt-1" /></label>
              <label className="block">Author<input name={`a${d.id}`} maxLength={300} defaultValue={d.author} className="field mt-1" /></label>
              <label className="block">Read by<input name={`n${d.id}`} maxLength={300} defaultValue={d.narrator} className="field mt-1" /></label>
              <SeriesFields id={d.id} series={d.series} part={d.part} hint="Leave these empty and nomono looks them up." />
            </div>}
          </div>
        ))}
        {fresh.length > 0 && able && (
          <fieldset className="mt-6 border-t border-line pt-5">
            <legend className="sr-only">Where to keep the audio</legend>
            <div className="grid gap-2">
              {([["device", "Only on this device", "Nothing is uploaded. Keep your original file as a backup."], ["cloud", "In the cloud", `For all your devices. ${gb(Math.max(0, room))} free.`]] as const).map(([id, name, about]) => (
                <label key={id} className={`shape shape-sm flex cursor-pointer items-center gap-3 px-4 py-3 has-focus-visible:outline-2 has-focus-visible:-outline-offset-4 ${where === id ? "bg-ink/12" : ""}`}>
                  <input type="radio" name="where" className="peer sr-only" checked={where === id} onChange={() => choose(id)} />
                  <span aria-hidden className="size-5 shrink-0 rounded-full border-2 border-ink peer-checked:border-[6px]" />
                  <span><span className="block font-semibold">{name}</span><span className="block text-[15px] leading-5 text-soft">{about}</span></span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {drafts.length > 0 && <HomeHint className="mt-4" />}
        {skipped.length > 0 && <ul className="mt-5 space-y-1 text-[15px] text-danger">{skipped.slice(0, 5).map((s) => <li key={s}>{s}</li>)}{skipped.length > 5 && <li>And {skipped.length - 5} more.</li>}</ul>}
        {tight && (
          <section className="mt-6 border-t border-line pt-5">
            <p role="alert" className="font-semibold text-danger">{size > limit ? `This is ${gb(size)}, and the whole library holds ${gb(limit)}.` : `You need ${gb(size - room)} more room.`}</p>
            <p className="mt-1 mb-4 text-[15px]">{size > limit ? (drafts.length > 1 ? "Leave some books out." : "A smaller version of the book would fit.") : drafts.length > 1 ? "Leave a book out above, or delete one you're done with." : "Delete a book you're done with, and this one can go up."}</p>
            {size <= limit && <StorageList />}
          </section>
        )}
        <div className="mt-6 flex gap-2">
          <button type="button" className="btn btn-calm shape flex-1" onClick={closeDrafts}>{drafts.length ? "Cancel" : "Close"}</button>
          {drafts.length > 0 && <button disabled={tight} className="btn btn-main shape flex-1">{where === "cloud" && fresh.length ? "Upload" : "Add"} {gb(all)}</button>}
        </div>
      </form>
    </Dialog>
  );
}
