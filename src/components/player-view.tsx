"use client";
import {
  ArrowClockwiseIcon, ArrowCounterClockwiseIcon, BookmarkSimpleIcon, CaretDownIcon, GaugeIcon, MoonIcon, PauseIcon, PlayIcon,
  SkipBackIcon, SkipForwardIcon, SpinnerGapIcon, TrashIcon,
} from "@phosphor-icons/react";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { addBookmark, library, removeBookmark } from "@/lib/library";
import { chapterAt, chapterEnd, player, seek, setRate, setSleep, skip, skipChapter, toggle } from "@/lib/player";
import { clock, rateText, span } from "@/lib/time";
import type { Book } from "@/lib/types";
import { Cover } from "./cover";
import { DeviceButton } from "./device-button";
import { Dialog } from "./dialog";
import { Rail } from "./rail";

export function PlayButton({ size = 72 }: { size?: number }) {
  const playing = player.use((s) => s.playing), waiting = player.use((s) => s.waiting);
  const Icon = playing ? PauseIcon : PlayIcon;
  return (
    <button onClick={toggle} aria-label={playing || waiting ? "Pause" : "Play"} className="btn btn-main shape shrink-0 p-0" style={{ width: size, height: size }}>
      {waiting ? <SpinnerGapIcon size={size * 0.45} weight="bold" aria-hidden className="turning" /> : <Icon size={size * 0.45} weight="fill" aria-hidden />}
    </button>
  );
}

function Skip({ by }: { by: number }) {
  const Icon = by < 0 ? ArrowCounterClockwiseIcon : ArrowClockwiseIcon, n = Math.abs(by);
  return (
    <button onClick={() => skip(by)} aria-label={`${by < 0 ? "Back" : "Forward"} ${n} seconds`} className="tap relative size-14">
      <Icon size={42} weight="light" aria-hidden />
      <span aria-hidden className="digits absolute inset-0 grid place-items-center pt-0.5 text-[13px] font-semibold">{n}</span>
    </button>
  );
}

type Panel = "speed" | "sleep" | "mark";

function Tool({ on, icon, children, onClick }: { on: boolean; icon: ReactNode; children: ReactNode; onClick: () => void }) {
  return <button aria-expanded={on} onClick={onClick} className={`btn shape shape-sm flex-1 px-2 ${on ? "btn-main" : "btn-calm"}`}>{icon}<span className="truncate">{children}</span></button>;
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

function Chapters({ book, now }: { book: Book; now: number }) {
  const row = useRef<HTMLButtonElement>(null);
  useEffect(() => { const r = row.current, box = r?.closest<HTMLElement>("[data-scroll]"); if (r && box && box.scrollHeight > box.clientHeight) box.scrollTop = r.offsetTop - box.clientHeight / 3; }, [book.id]);
  return (
    <ol>
      {book.chapters.map((c, i) => (
        <li key={i}>
          <button ref={i === now ? row : undefined} aria-current={i === now || undefined} onClick={() => seek(c.start)}
            className={`flex min-h-12 w-full items-center gap-4 px-3 py-2 text-left ${i === now ? "shape shape-sm bg-accent font-semibold text-on" : "border-b border-line"}`}>
            <span className="min-w-0 flex-1">{c.title || `Chapter ${i + 1}`}</span>
            <span className={`digits text-[15px] ${i === now ? "" : "text-soft"}`}>{clock(chapterEnd(book, i) - c.start)}</span>
          </button>
        </li>
      ))}
    </ol>
  );
}

function Marks({ book }: { book: Book }) {
  const all = library.use((s) => s.data?.bookmarks), mine = (all ?? []).filter((m) => m.bookId === book.id);
  if (!mine.length) return <p className="px-3 py-6 text-soft">No bookmarks yet. Press Bookmark while you listen to keep a moment.</p>;
  return (
    <ul>
      {mine.map((m) => (
        <li key={m.id} className="flex items-center border-b border-line">
          <button onClick={() => seek(m.position)} className="min-h-14 min-w-0 flex-1 px-3 py-2 text-left">
            <span className="digits">{clock(m.position)}</span>
            <span className="block truncate text-[15px] text-soft">{m.note || book.chapters[chapterAt(book.chapters, m.position)]?.title}</span>
          </button>
          <button onClick={() => removeBookmark(m.id)} aria-label={`Delete the bookmark at ${clock(m.position)}`} className="tap"><TrashIcon size={20} aria-hidden /></button>
        </li>
      ))}
    </ul>
  );
}

function Playing({ book, close }: { book: Book; close: () => void }) {
  const { position, rate, sleep, error } = player.use((s) => s);
  const [panel, setPanel] = useState<Panel | null>(null), [list, setList] = useState<"chapters" | "marks">("chapters");
  const many = book.chapters.length > 1, i = chapterAt(book.chapters, position), start = book.chapters[i]?.start ?? 0;
  const flip = (p: Panel) => setPanel(panel === p ? null : p), shut = () => setPanel(null);
  return (
    <div className="pt-safe flex min-h-full flex-col lg:h-full">
      <header className="flex items-center justify-between px-3 py-2 md:px-6">
        <button onClick={close} aria-label="Back to the library" className="tap"><CaretDownIcon size={26} weight="bold" aria-hidden /></button>
        <p className="text-[15px] text-soft">{span((book.duration - position) / rate)} left{rate !== 1 && ` at ${rateText(rate)}`}</p>
        <span className="w-11" />
      </header>
      <div className="mx-auto grid w-full max-w-[1160px] flex-1 gap-x-16 px-5 pb-8 md:px-8 lg:min-h-0 lg:grid-cols-[minmax(0,1fr)_minmax(0,400px)]">
        <section className="mx-auto flex w-full max-w-[560px] flex-col justify-center lg:min-h-0 lg:overflow-y-auto lg:px-1">
          <Cover book={book} className="mx-auto w-[min(68vw,34dvh,360px)]" />
          <div className="mt-6 text-center">
            <h2 className="clip2 text-[clamp(1.5rem,1.2rem+1.2vw,2rem)]">{book.title}</h2>
            <p className="mt-1.5 text-soft">{[book.author, book.narrator && `read by ${book.narrator}`].filter(Boolean).join(", ")}</p>
          </div>
          <div className="mt-5 space-y-2">
            {many && <p className="truncate text-center font-semibold">{book.chapters[i].title || `Chapter ${i + 1}`}</p>}
            {many && <Rail name="Chapter" value={position - start} length={chapterEnd(book, i) - start} rate={rate} colour="var(--left)" onSeek={(v) => seek(start + v)} />}
            <Rail name="Book" thin={many} value={position} length={book.duration} rate={rate} colour={many ? "var(--right)" : "var(--left)"} onSeek={seek} />
          </div>
          <div className="mt-4 flex items-center justify-center gap-2 sm:gap-4">
            <button onClick={() => skipChapter(-1)} disabled={!many} aria-label="Start of the chapter" className="tap disabled:invisible"><SkipBackIcon size={26} weight="fill" aria-hidden /></button>
            <Skip by={-15} />
            <PlayButton size={76} />
            <Skip by={30} />
            <button onClick={() => skipChapter(1)} disabled={!many || i === book.chapters.length - 1} aria-label="Next chapter" className="tap disabled:opacity-30"><SkipForwardIcon size={26} weight="fill" aria-hidden /></button>
          </div>
          {error && <p role="alert" className="mt-4 text-center font-semibold text-danger">{error}</p>}
          <div className="mt-6 flex gap-2">
            <Tool on={panel === "speed"} onClick={() => flip("speed")} icon={<GaugeIcon size={20} weight="fill" aria-hidden />}>{rateText(rate)}<span className="sr-only"> speed</span></Tool>
            <Tool on={panel === "sleep"} onClick={() => flip("sleep")} icon={<MoonIcon size={20} weight="fill" aria-hidden />}>
              {!sleep ? "Sleep" : sleep.kind === "time" ? <span className="digits">{clock(sleep.left)}</span> : "Chapter"}
            </Tool>
            <Tool on={panel === "mark"} onClick={() => flip("mark")} icon={<BookmarkSimpleIcon size={20} weight="fill" aria-hidden />}>Bookmark</Tool>
          </div>
          {panel && (
            <div className="mt-3">
              {panel === "speed" ? <Speed rate={rate} /> : panel === "sleep" ? <SleepPanel chapters={many} close={shut} /> : <MarkPanel book={book} close={shut} />}
            </div>
          )}
          <DeviceButton book={book} className="mt-2 w-full" />
        </section>
        <section className="mt-8 flex flex-col lg:mt-0 lg:min-h-0">
          <div className="flex gap-2 pb-3">
            {([["chapters", "Chapters"], ["marks", "Bookmarks"]] as const).map(([id, name]) => (
              <button key={id} aria-pressed={list === id} onClick={() => setList(id)} className={`btn shape shape-sm ${list === id ? "btn-calm" : "text-soft"}`}>{name}</button>
            ))}
          </div>
          <div data-scroll className="relative lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
            {list === "marks" ? <Marks book={book} /> : many ? <Chapters book={book} now={i} /> : <p className="px-3 py-6 text-soft">This file has no chapter marks.</p>}
          </div>
        </section>
      </div>
    </div>
  );
}

export function PlayerView({ book, open, onClose }: { book: Book | undefined; open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open && !!book} onClose={onClose} label={book ? `Player: ${book.title}` : "Player"} className="full overflow-y-auto">
      {book && <Playing key={book.id} book={book} close={onClose} />}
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
        <Skip by={-15} />
        <PlayButton size={52} />
      </div>
    </aside>
  );
}
