"use client";
import {
  AirplayIcon, ArrowClockwiseIcon, ArrowCounterClockwiseIcon, BookmarkSimpleIcon, CaretDownIcon, CheckCircleIcon, DotsThreeIcon, DownloadSimpleIcon, FolderOpenIcon,
  ListBulletsIcon, PauseIcon, PlayIcon, SkipBackIcon, SkipForwardIcon, SpinnerGapIcon, TimerIcon, TrashIcon, XIcon,
} from "@phosphor-icons/react";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { download, downloads, pauseDownload, useAway } from "@/lib/downloads";
import { addBookmark, inCloud, library, removeBookmark } from "@/lib/library";
import { airplay, canAirplay, chapterAt, chapterEnd, player, seek, setRate, setSleep, skip, skipChapter, toggle } from "@/lib/player";
import { clock, gb, rateText, span } from "@/lib/time";
import type { Book } from "@/lib/types";
import { pickFiles } from "@/lib/upload";
import { Cover } from "./cover";
import { DeviceButton } from "./device-button";
import { Dialog } from "./dialog";
import { Rail } from "./rail";

/** Play and pause, or the download when the book isn't on this device yet. */
export function PlayButton({ book, size = 72 }: { book: Book; size?: number }) {
  const { playing, waiting, stream } = player.use((s) => s), away = useAway(book.id), local = downloads.use((s) => s.books[book.id]);
  const look = { className: "btn btn-main shape round shrink-0 p-0", style: { width: size, height: size } };
  if (away && !stream && !playing) {
    if (!inCloud(book)) return <button {...look} onClick={pickFiles} aria-label={`Choose the file of ${book.title}`}><FolderOpenIcon size={size * 0.45} weight="bold" aria-hidden /></button>;
    const done = Math.floor(((local?.have ?? 0) / book.size) * 100);
    if (local?.state === "loading") return <button {...look} onClick={() => pauseDownload(book.id)} aria-label={`Pause download, ${done}%`}><span className="digits" style={{ fontSize: size * 0.26 }}>{done}%</span></button>;
    return <button {...look} onClick={() => void download(book)} aria-label={local ? `Resume download, ${done}%` : `Download, ${gb(book.size)}`}><DownloadSimpleIcon size={size * 0.45} weight="bold" aria-hidden /></button>;
  }
  const Icon = playing ? PauseIcon : PlayIcon;
  return (
    <button {...look} onClick={toggle} aria-label={playing || waiting ? "Pause" : "Play"}>
      {waiting ? <SpinnerGapIcon size={size * 0.45} weight="bold" aria-hidden className="turning" /> : <Icon size={size * 0.45} weight="fill" aria-hidden />}
    </button>
  );
}

function Skip({ by }: { by: number }) {
  const Icon = by < 0 ? ArrowCounterClockwiseIcon : ArrowClockwiseIcon, n = Math.abs(by);
  return (
    <button onClick={() => skip(by)} aria-label={`${by < 0 ? "Back" : "Forward"} ${n} seconds`} className="tap relative size-14">
      <Icon size={44} aria-hidden />
      <span aria-hidden className="digits absolute inset-0 grid place-items-center pt-0.5 text-[14px] font-bold">{n}</span>
    </button>
  );
}

type Panel = "chapters" | "marks" | "details" | "speed" | "sleep" | "mark" | "device";
const TITLES: Record<Panel, string> = { chapters: "Chapters", marks: "Bookmarks", details: "Title details", speed: "Speed", sleep: "Sleep timer", mark: "Add a bookmark", device: "On this device" };

/** One of the four along the bottom: what it is now, and its name below. */
function Tool({ name, label, children, onClick }: { name: string; label?: string; children: ReactNode; onClick: () => void }) {
  return (
    <button onClick={onClick} aria-label={label} className="flex min-h-16 min-w-0 flex-1 flex-col items-center justify-end gap-1.5 transition-[scale] active:scale-95">
      <span className="grid h-8 place-items-center text-[22px] font-bold leading-none">{children}</span>
      <span className="text-[14px] leading-5">{name}</span>
    </button>
  );
}

function Details({ book }: { book: Book }) {
  const rows = [["Author", book.author], ["Read by", book.narrator], ["Length", span(book.duration)], ["Chapters", book.chapters.length > 1 ? String(book.chapters.length) : ""],
    ["Size", gb(book.size)], ["Added", new Date(book.addedAt).toLocaleDateString(undefined, { dateStyle: "long" })]].filter(([, v]) => v);
  return (
    <>
      <p className="mb-3 text-[20px] font-semibold leading-snug">{book.title}</p>
      <dl>{rows.map(([k, v]) => <div key={k} className="flex gap-4 border-t border-line py-2.5"><dt className="w-24 shrink-0 text-soft">{k}</dt><dd className="min-w-0 flex-1">{v}</dd></div>)}</dl>
    </>
  );
}

function Speed({ rate }: { rate: number }) {
  return (
    <div>
      <div className="flex items-center justify-between">
        <button className="btn btn-calm shape shape-sm" aria-label="Slower" onClick={() => setRate(rate - 0.05)}>−</button>
        <output className="digits text-[26px]">{rateText(rate)}</output>
        <button className="btn btn-calm shape shape-sm" aria-label="Faster" onClick={() => setRate(rate + 0.05)}>+</button>
      </div>
      <div className="mt-3 flex gap-1.5">
        {[0.8, 1, 1.25, 1.5, 1.75, 2].map((r) => <button key={r} aria-pressed={rate === r} onClick={() => setRate(r)} className={`btn digits shape shape-sm flex-1 px-0 ${rate === r ? "btn-main" : "btn-calm"}`}>{r}</button>)}
      </div>
    </div>
  );
}

function SleepPanel({ chapters, close }: { chapters: boolean; close: () => void }) {
  const sleep = player.use((s) => s.sleep);
  const set = (to: Parameters<typeof setSleep>[0]) => { setSleep(to); close(); };
  return (
    <div className="grid grid-cols-3 gap-1.5">
      {[10, 20, 30, 45, 60].map((m) => <button key={m} className="btn btn-calm shape shape-sm px-1" onClick={() => set(m)}>{m} min</button>)}
      {chapters && <button className="btn btn-calm shape shape-sm px-1" onClick={() => set("chapter")}>End of chapter</button>}
      {sleep && <button className="btn btn-calm shape shape-sm col-span-3" onClick={() => set(null)}>Turn off the timer</button>}
    </div>
  );
}

function MarkPanel({ book, close }: { book: Book; close: () => void }) {
  // The moment the button was pressed, not the moment the note is done.
  const [at] = useState(() => player.get().position);
  const save = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    addBookmark(book.id, at, String(new FormData(e.currentTarget).get("note") ?? "").trim());
    close();
  };
  return (
    <form onSubmit={save} className="flex items-end gap-2">
      <label className="flex-1 text-[15px]">Note for {clock(at)}, if you like<input name="note" className="field mt-1" maxLength={1000} autoComplete="off" /></label>
      <button className="btn btn-main shape shape-sm min-h-12">Save</button>
    </form>
  );
}

function Chapters({ book, now, close }: { book: Book; now: number; close: () => void }) {
  const row = useRef<HTMLButtonElement>(null);
  useEffect(() => { const r = row.current, box = r?.closest<HTMLElement>("dialog"); if (r && box && box.scrollHeight > box.clientHeight) box.scrollTop = r.offsetTop - box.clientHeight / 3; }, [book.id]);
  return (
    <ol>
      {book.chapters.map((c, i) => (
        <li key={i}>
          <button ref={i === now ? row : undefined} aria-current={i === now || undefined} onClick={() => { seek(c.start); close(); }}
            className={`flex min-h-12 w-full items-center gap-4 px-3 py-2 text-left ${i === now ? "shape shape-sm bg-accent font-semibold text-on" : "border-b border-line"}`}>
            <span className="min-w-0 flex-1">{c.title || `Chapter ${i + 1}`}</span>
            <span className={`digits text-[15px] ${i === now ? "" : "text-soft"}`}>{clock(chapterEnd(book, i) - c.start)}</span>
          </button>
        </li>
      ))}
    </ol>
  );
}

function Marks({ book, close }: { book: Book; close: () => void }) {
  const all = library.use((s) => s.data?.bookmarks), mine = (all ?? []).filter((m) => m.bookId === book.id);
  if (!mine.length) return <p className="py-4 text-soft">No bookmarks yet. Press Bookmark while you listen to keep a moment.</p>;
  return (
    <ul>
      {mine.map((m) => (
        <li key={m.id} className="flex items-center border-b border-line">
          <button onClick={() => { seek(m.position); close(); }} className="min-h-14 min-w-0 flex-1 px-3 py-2 text-left">
            <span className="digits">{clock(m.position)}</span>
            <span className="block truncate text-[15px] text-soft">{m.note || book.chapters[chapterAt(book.chapters, m.position)]?.title}</span>
          </button>
          <button onClick={() => removeBookmark(m.id)} aria-label={`Delete the bookmark at ${clock(m.position)}`} className="tap"><TrashIcon size={20} aria-hidden /></button>
        </li>
      ))}
    </ul>
  );
}

function Playing({ book, close, onMore }: { book: Book; close: () => void; onMore: () => void }) {
  const { position, rate, sleep, error } = player.use((s) => s), away = useAway(book.id), local = downloads.use((s) => s.books[book.id]);
  const [panel, setPanel] = useState<Panel | null>(null), shut = () => setPanel(null);
  const many = book.chapters.length > 1, i = chapterAt(book.chapters, position), start = many ? book.chapters[i].start : 0, end = many ? chapterEnd(book, i) : book.duration;
  const left = `${span((book.duration - position) / rate)} left`;
  return (
    <div className="pt-safe pb-safe relative isolate flex min-h-full flex-col">
      {book.cover && (
        <div aria-hidden className="absolute inset-x-0 top-0 -z-10 h-[58%] overflow-hidden opacity-55 [mask-image:linear-gradient(#000_35%,transparent)]">
          {/* eslint-disable-next-line @next/next/no-img-element -- the cover again, as a wash of its own colours */}
          <img src={`/api/books/${book.id}/cover?v=${book.cover}`} alt="" className="size-full scale-125 object-cover blur-[60px]" />
        </div>
      )}
      <header className="flex items-center justify-between px-4 py-3 md:px-8">
        <button onClick={close} aria-label="Back to the library" className="round grid size-12 place-items-center bg-sheet/75"><CaretDownIcon size={24} weight="bold" aria-hidden /></button>
        <div className="round flex bg-sheet/75">
          {canAirplay() && <button onClick={airplay} aria-label="Choose a speaker" className="grid h-12 w-14 place-items-center"><AirplayIcon size={24} weight="bold" aria-hidden /></button>}
          <button onClick={onMore} aria-label={`Options for ${book.title}`} className="grid h-12 w-14 place-items-center"><DotsThreeIcon size={30} weight="bold" aria-hidden /></button>
        </div>
      </header>
      <section className="mx-auto flex w-full max-w-[520px] flex-1 flex-col justify-between gap-y-4 px-6 pt-2 pb-5">
        <h2 className="sr-only">{book.title}</h2>
        <Cover book={book} className={`mx-auto w-[max(120px,min(70vw,400px,100dvh-470px-env(safe-area-inset-top)-env(safe-area-inset-bottom)))] ${away ? "opacity-60" : ""}`} />
        <p className="clip2 text-center text-[20px] font-bold leading-snug">{many ? book.chapters[i].title || `Chapter ${i + 1}` : book.title}</p>
        <div className="-mx-6 flex gap-2 overflow-x-auto px-6 [scrollbar-width:none]">
          {many && <button onClick={() => setPanel("chapters")} aria-label="Chapters" className="chip w-12 shrink-0 p-0"><ListBulletsIcon size={22} weight="bold" aria-hidden /></button>}
          <button onClick={() => setPanel("marks")} className="chip">Bookmarks</button>
          <button onClick={() => setPanel("details")} className="chip">Title details</button>
        </div>
        <Rail name={many ? "Chapter" : "Book"} middle={left} value={position - start} length={end - start} rate={rate} colour="var(--left)" onSeek={(v) => seek(start + v)} />
        <div className="-mx-2 flex items-center justify-between">
          <button onClick={() => skipChapter(-1)} disabled={!many} aria-label="Start of the chapter" className="tap disabled:opacity-30"><SkipBackIcon size={30} weight="fill" aria-hidden /></button>
          <Skip by={-30} />
          <PlayButton book={book} size={84} />
          <Skip by={30} />
          <button onClick={() => skipChapter(1)} disabled={!many || i === book.chapters.length - 1} aria-label="Next chapter" className="tap disabled:opacity-30"><SkipForwardIcon size={30} weight="fill" aria-hidden /></button>
        </div>
        {error && <p role="alert" className="text-center font-semibold text-danger">{error}</p>}
        <div className="-mx-3 flex">
          <Tool name="Speed" label={`${rateText(rate)} speed`} onClick={() => setPanel("speed")}>{rateText(rate)}</Tool>
          <Tool name={sleep?.kind === "chapter" ? "End of chapter" : "Timer"} onClick={() => setPanel("sleep")}>
            {sleep?.kind === "time" ? <span className="digits text-[19px]">{clock(sleep.left)}</span> : <TimerIcon size={30} weight={sleep ? "fill" : "regular"} aria-hidden />}
          </Tool>
          <Tool name={!away ? "On device" : inCloud(book) ? "Download" : "Add file"} label={away ? inCloud(book) ? "Download options" : "Add its file" : "On this device. Options"} onClick={() => setPanel("device")}>
            {local?.state === "loading" ? <span className="digits text-[19px]">{Math.floor((local.have / book.size) * 100)}%</span> : away ? inCloud(book) ? <DownloadSimpleIcon size={30} aria-hidden /> : <FolderOpenIcon size={30} aria-hidden /> : <CheckCircleIcon size={30} weight="fill" aria-hidden />}
          </Tool>
          <Tool name="Bookmark" onClick={() => setPanel("mark")}><BookmarkSimpleIcon size={30} aria-hidden /></Tool>
        </div>
      </section>
      {panel && (
        <Dialog key={panel} onClose={shut} label={TITLES[panel]} className="sheet">
          <div className="pb-safe">
            <div className="sticky top-0 z-10 flex items-center justify-between bg-sheet py-3 pr-3 pl-5">
              <h3 className="text-[20px]">{TITLES[panel]}</h3>
              <button onClick={shut} aria-label="Close" className="tap"><XIcon size={22} weight="bold" aria-hidden /></button>
            </div>
            <div className="px-5 pb-6">
              {panel === "chapters" && (
                <>
                  <Rail name="Book" middle="Whole book" value={position} length={book.duration} rate={rate} colour="var(--right)" onSeek={seek} />
                  <div className="-mx-3 mt-4"><Chapters book={book} now={i} close={shut} /></div>
                </>
              )}
              {panel === "marks" && <div className="-mx-3 px-3"><Marks book={book} close={shut} /></div>}
              {panel === "details" && <Details book={book} />}
              {panel === "speed" && <Speed rate={rate} />}
              {panel === "sleep" && <SleepPanel chapters={many} close={shut} />}
              {panel === "mark" && <MarkPanel book={book} close={shut} />}
              {panel === "device" && (
                <>
                  <p className="mb-4">{!inCloud(book) ? away ? "The audio of this book was never uploaded, or its cloud copy was deleted. Choose the same file again, and it carries on where you were." : `${gb(book.size)} on this device, and nowhere else. If you remove it, you need the original file to listen again.` : away ? `Downloading takes ${gb(book.size)}. After that it plays from this device, with or without a connection.` : `${gb(book.size)} on this device. Offloading frees that space here; the book stays in your library, faded, until you download it again.`}</p>
                  <DeviceButton book={book} className="w-full" />
                </>
              )}
            </div>
          </div>
        </Dialog>
      )}
    </div>
  );
}

export function PlayerView({ book, open, onClose, onMore }: { book: Book | undefined; open: boolean; onClose: () => void; onMore: () => void }) {
  return (
    <Dialog open={open && !!book} onClose={onClose} label={book ? `Player: ${book.title}` : "Player"} className="full overflow-y-auto">
      {book && <Playing key={book.id} book={book} close={onClose} onMore={onMore} />}
    </Dialog>
  );
}

export function MiniPlayer({ book, onOpen }: { book: Book; onOpen: () => void }) {
  const position = player.use((s) => s.position), error = player.use((s) => s.error);
  const chapter = book.chapters.length > 1 ? book.chapters[chapterAt(book.chapters, position)]?.title : book.author;
  return (
    <aside aria-label="Now playing" className="pb-safe fixed inset-x-0 bottom-0 z-10 bg-sheet">
      <div aria-hidden className="h-1" style={{ background: `linear-gradient(90deg, var(--right) ${(position / book.duration) * 100}%, var(--groove) 0)` }} />
      <div className="mx-auto flex max-w-[1240px] items-center gap-3 px-3 py-2 md:px-8">
        <button onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-3 text-left">
          <Cover book={book} className="shape-sm w-13 shrink-0" />
          <span className="min-w-0 leading-snug">
            <span className="block truncate font-semibold"><span className="sr-only">Open the player: </span>{book.title}</span>
            <span className={`block truncate text-[15px] ${error ? "text-danger" : "text-soft"}`}>{error || chapter}</span>
          </span>
        </button>
        <Skip by={-30} />
        <PlayButton book={book} size={52} />
      </div>
    </aside>
  );
}
