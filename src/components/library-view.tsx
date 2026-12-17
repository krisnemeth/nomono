"use client";
import { CloudSlashIcon, DotsThreeIcon, DownloadSimpleIcon, FolderOpenIcon, MagnifyingGlassIcon, PlayIcon, PlusIcon, RowsIcon, SpinnerGapIcon, SquaresFourIcon, XIcon } from "@phosphor-icons/react";
import { useEffect, useRef, useState, type DragEvent } from "react";
import { authClient } from "@/lib/auth-client";
import { download, downloads, scan, useAway, wipe } from "@/lib/downloads";
import { inCloud, library, loadLibrary } from "@/lib/library";
import { forgetApp, keepApp } from "@/lib/offline";
import { chapterAt, eject, load, play, player, refresh, restore } from "@/lib/player";
import { shelves } from "@/lib/shelf";
import { notice, saved } from "@/lib/store";
import { gb, span } from "@/lib/time";
import type { Book } from "@/lib/types";
import { cancel, pickFiles, read, retry, uploads, type Running } from "@/lib/upload";
import { BookDialog } from "./book-dialog";
import { BottomBar } from "./bottom-bar";
import { Cover } from "./cover";
import { Dialog } from "./dialog";
import { HomeHint } from "./home-hint";
import { PlayerView } from "./player-view";
import { StorageList } from "./storage-list";
import { ThemePicker } from "./theme-picker";
import { UploadDialog } from "./upload-dialog";
import { Wordmark } from "./wordmark";

type Filter = "all" | "device" | "finished";
const FILTERS: [Filter, string][] = [["all", "All"], ["device", "On this device"], ["finished", "Finished"]];
type Order = "recent" | "series";
const ORDERS: [Order, string][] = [["recent", "Recent"], ["series", "By series"]];
type View = "grid" | "list";
const GRID = "grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 md:gap-x-6 lg:grid-cols-5";

async function sync() {
  await loadLibrary();
  const { data, offline, status } = library.get();
  if (!data) return;
  await scan(data.books, status === "ready" && !offline);
  restore();
  refresh();
}

function left(b: Book, live: number | null) {
  if (live === null && b.progress?.finished) return "Finished";
  const at = live ?? b.progress?.position;
  return at ? `${span(b.duration - at)} left` : span(b.duration);
}

/** What a book on the shelf shows, in either view. */
function useShown(book: Book) {
  const local = downloads.use((s) => s.books[book.id]), away = useAway(book.id), loading = local?.state === "loading";
  const live = player.use((s) => (s.bookId === book.id && s.playing ? s.position : null));
  return {
    away, loading,
    at: live !== null ? live / book.duration : book.progress && !book.progress.finished ? book.progress.position / book.duration : 0,
    status: loading ? `Downloading, ${Math.floor((local.have / book.size) * 100)}%` : left(book, live),
  };
}
const bar = (at: number) => ({ background: at ? `linear-gradient(90deg, var(--mark) ${at * 100}%, var(--groove) 0)` : undefined });

function Fetch({ book }: { book: Book }) {
  const cloud = inCloud(book), Icon = cloud ? DownloadSimpleIcon : FolderOpenIcon;
  return <button onClick={() => { if (cloud) void download(book); else pickFiles(); }} aria-label={cloud ? `Download ${book.title}, ${gb(book.size)}` : `Choose the file of ${book.title}`} className="btn btn-main shape shape-sm pointer-events-auto size-11 shrink-0 p-0"><Icon size={22} weight="bold" aria-hidden /></button>;
}
const More = ({ book, onMore }: { book: Book; onMore: () => void }) => <button onClick={onMore} aria-label={`Options for ${book.title}`} className="tap -mr-2 shrink-0"><DotsThreeIcon size={26} weight="bold" aria-hidden /></button>;

type Item = { book: Book; /** shows which book of its series it is */ numbered: boolean; onOpen: () => void; onMore: () => void };
const byline = ({ book, numbered }: Item) => [numbered && book.part !== null && `Book ${book.part}`, book.author].filter(Boolean).join(", ");

function Tile(item: Item) {
  const { book, onOpen, onMore } = item, { away, loading, at, status } = useShown(book);
  return (
    <li className="relative min-w-0">
      <button onClick={onOpen} className="block w-full text-left transition-[scale] active:scale-[.98]">
        <Cover book={book} />
        <span aria-hidden className="mt-2 block h-1" style={bar(at)} />
        <span className="caption mt-1.5 block">
          <span className="clip2 font-semibold leading-snug">{book.title}</span>
          <span className="block truncate text-[15px] text-soft">{byline(item)}</span>
        </span>
        {away && <span className="sr-only">Not on this device</span>}
      </button>
      {away && !loading && <div className="pointer-events-none absolute inset-x-0 top-0 flex aspect-square items-end justify-end p-2"><Fetch book={book} /></div>}
      <div className="caption caption-end flex items-center justify-between text-[15px] text-soft">
        <span className="min-w-0 truncate">{status}</span>
        <More book={book} onMore={onMore} />
      </div>
    </li>
  );
}

function Row(item: Item) {
  const { book, onOpen, onMore } = item, { away, loading, at, status } = useShown(book);
  return (
    <li className="row">
      <button onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-3 text-left">
        {book.cover
          ? <Cover book={book} className="shape-sm w-16 shrink-0" />
          : <span aria-hidden className="shape-sm grid size-16 shrink-0 place-items-center bg-sheet text-[24px] font-bold text-ink">{[...book.title.trim()][0]?.toUpperCase()}</span>}
        <span className="min-w-0 flex-1">
          <span className="clip2 font-semibold leading-snug">{book.title}</span>
          <span className="block truncate text-[15px] leading-5 text-soft">{byline(item)}</span>
          <span className="block truncate text-[15px] leading-5 text-soft">{status}</span>
          {at > 0 && <span aria-hidden className="mt-1.5 block h-1 max-w-md" style={bar(at)} />}
        </span>
        {away && <span className="sr-only">Not on this device</span>}
      </button>
      {away && !loading && <Fetch book={book} />}
      <More book={book} onMore={onMore} />
    </li>
  );
}

function UploadTile({ run }: { run: Running }) {
  const share = run.sent / run.draft.size, doing = run.where === "device" ? "Copying" : "Uploading";
  return (
    <li className="min-w-0">
      <div className="relative">
        <Cover book={run.draft} src={run.draft.coverUrl} className="opacity-45" />
        <button onClick={() => cancel(run)} aria-label={`Cancel adding ${run.draft.title}`} className="btn btn-main shape shape-sm absolute top-2 right-2 size-11 p-0"><XIcon size={20} weight="bold" aria-hidden /></button>
      </div>
      <div role="progressbar" aria-label={`${doing} ${run.draft.title}`} aria-valuenow={Math.round(share * 100)} className="mt-2 h-1" style={{ background: `linear-gradient(90deg, var(--mark) ${share * 100}%, var(--groove) 0)` }} />
      <div className="caption caption-all mt-1.5">
      <p className="clip2 font-semibold leading-snug">{run.draft.title}</p>
      {run.state === "failed"
        ? <p className="text-[15px] text-danger">{run.error} <button className="min-h-11 font-semibold underline underline-offset-3" onClick={() => retry(run.draft.id)}>Try again</button></p>
        : <p className="text-[15px] text-soft">{run.state === "queued" ? "Waiting" : share >= 1 ? "Finishing up" : `${doing}, ${Math.floor(share * 100)}%`}</p>}
      </div>
    </li>
  );
}

function Continue({ book, onOpen }: { book: Book; onOpen: () => void }) {
  const live = player.use((s) => (s.bookId === book.id ? s.position : null));
  const playing = player.use((s) => s.bookId === book.id && s.playing), away = useAway(book.id) && !playing, loading = downloads.use((s) => s.books[book.id]?.state === "loading");
  const position = live ?? book.progress?.position ?? 0, i = chapterAt(book.chapters, position);
  return (
    <section aria-label="Continue listening" className="panel shape mb-10 flex items-center gap-5 p-4 sm:gap-8 sm:p-6">
      <Cover book={book} className="w-[30vw] max-w-[220px] shrink-0" />
      <div className="min-w-0 flex-1">
        <h2 className="clip2 text-[clamp(1.35rem,1rem+2vw,2.25rem)]">{book.title}</h2>
        <p className="mt-1 truncate text-soft">{book.chapters.length > 1 ? book.chapters[i].title || `Chapter ${i + 1}` : book.author}</p>
        <div aria-hidden className="mt-4 h-1.5 max-w-md sm:mt-6" style={{ borderRadius: "min(var(--radius), 99px)", background: `linear-gradient(90deg, var(--mark) ${(position / book.duration) * 100}%, var(--groove) 0)` }} />
        <p className="mt-2 text-[15px]">{span(book.duration - position)} left</p>
        <button className="btn btn-main shape shape-sm mt-3" onClick={() => { if (!playing) { load(book); if (!away) play(); else if (!inCloud(book)) return pickFiles(); else if (!loading) void download(book); } onOpen(); }}>{playing || (away && loading) ? "Open the player" : away && !inCloud(book) ? <><FolderOpenIcon size={20} weight="bold" aria-hidden />Choose its file</> : away ? <><DownloadSimpleIcon size={20} weight="bold" aria-hidden />Download, {gb(book.size)}</> : <><PlayIcon size={20} weight="fill" aria-hidden />Continue</>}</button>
      </div>
    </section>
  );
}

function Settings({ onClose }: { onClose: () => void }) {
  const data = library.use((s) => s.data)!, [leaving, setLeaving] = useState(false), here = downloads.use((s) => s.books);
  const only = data.books.filter((b) => !inCloud(b) && here[b.id]?.state === "done").length;
  const held = Object.values(here).reduce((n, l) => n + l.have, 0);
  const leave = async () => {
    eject();
    await authClient.signOut();
    await wipe();
    await forgetApp();
    saved.clear();
    location.assign("/auth/sign-in");
  };
  return (
    <Dialog onClose={onClose} label="Settings">
      <div className="space-y-6 p-5 sm:p-6">
        <div className="flex items-start justify-between"><h2 className="text-[22px]">Settings</h2><button onClick={onClose} aria-label="Close" className="tap -mt-2 -mr-2"><XIcon size={22} weight="bold" aria-hidden /></button></div>
        <ThemePicker />
        <div>
          <h3 className="mb-2 font-semibold">Storage</h3>
          <div aria-hidden className="h-3" style={{ borderRadius: "min(var(--radius), 99px)", background: `linear-gradient(90deg, var(--ink) ${(data.used / data.limit) * 100}%, var(--groove) 0)` }} />
          <p className="mt-2 text-[15px] text-soft">{gb(data.used)} of {gb(data.limit)} used in the cloud, {gb(Math.max(0, data.limit - data.used))} free. {held ? `${gb(held)} on this device.` : "Nothing on this device."}</p>
          <details className="mt-3">
            <summary className="btn btn-calm shape shape-sm cursor-pointer list-none [&::-webkit-details-marker]:hidden">Manage books</summary>
            <div className="mt-4"><StorageList /></div>
          </details>
        </div>
        <div className="border-t border-line pt-5">
          <p className="truncate text-[15px] text-soft">Signed in as {data.user.email}</p>
          {leaving ? (
            <>
              <p className="mt-2 mb-3">Signing out takes the downloads off this device. {only ? <strong className="text-danger">{only === 1 ? "One book is" : `${only} books are`} only on this device, so you&apos;d need the original {only === 1 ? "file" : "files"} again.</strong> : "Your library stays safe."}</p>
              <div className="flex gap-2"><button className="btn btn-calm shape shape-sm flex-1" onClick={() => setLeaving(false)}>Stay</button><button className="btn btn-main shape shape-sm flex-1" onClick={() => void leave()}>Sign out</button></div>
            </>
          ) : <button className="btn btn-calm shape shape-sm mt-3" onClick={() => setLeaving(true)}>Sign out</button>}
        </div>
      </div>
    </Dialog>
  );
}

export function LibraryView() {
  const { status, error, offline, data } = library.use((s) => s);
  const running = uploads.use((s) => s.running), reading = uploads.use((s) => s.reading);
  const here = downloads.use((s) => s.books), bookId = player.use((s) => s.bookId), message = notice.use((s) => s.text);
  const [filter, setFilter] = useState<Filter>("all"), [find, setFind] = useState("");
  const [open, setOpen] = useState(false), [settings, setSettings] = useState(false), [more, setMore] = useState<string | null>(null), [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const [order, setOrder] = useState<Order>(() => saved.get("order", "recent")), [view, setView] = useState<View>(() => saved.get("view", "grid"));

  useEffect(() => {
    void sync().then(keepApp);
    const back = () => { if (document.visibilityState === "visible") void sync(); };
    document.addEventListener("visibilitychange", back);
    addEventListener("online", back);
    return () => { document.removeEventListener("visibilitychange", back); removeEventListener("online", back); };
  }, []);

  const books = data?.books ?? [], last = (b: Book) => Math.max(b.addedAt, b.progress?.at ?? 0);
  const recent = books.filter((b) => b.progress?.position && !b.progress.finished).sort((a, b) => b.progress!.at - a.progress!.at)[0];
  const q = find.trim().toLowerCase();
  const shown = books.filter((b) => (filter === "all" || (filter === "device" ? here[b.id] : b.progress?.finished)) && (!q || `${b.title} ${b.author} ${b.narrator} ${b.series ?? ""}`.toLowerCase().includes(q))).sort((a, b) => last(b) - last(a));
  const groups = order === "series" ? shelves(shown) : [{ name: "", books: shown }], Item = view === "list" ? Row : Tile;
  const adding = filter === "all" && !q ? running.map((r) => <UploadTile key={r.draft.id} run={r} />) : [], apart = view === "list" || order === "series";
  const now = books.find((b) => b.id === bookId), chosen = books.find((b) => b.id === more), empty = status === "ready" && !books.length && !running.length;

  const home = () => { setFilter("all"); setFind(""); scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); };
  const take = (files: FileList | null) => { if (files?.length) void read([...files]); if (input.current) input.current.value = ""; };
  const drag = (on: boolean) => (e: DragEvent) => { if (!e.dataTransfer.types.includes("Files")) return; e.preventDefault(); setOver(on); };
  const add = (big = false) => <button onClick={() => input.current?.click()} disabled={!!reading || offline || !data} className={`btn btn-main shape shape-sm ${big ? "min-h-13 px-6" : ""}`}><PlusIcon size={20} weight="bold" aria-hidden />Add books</button>;

  return (
    <div className="min-h-dvh pb-[calc(var(--bar-foot)+96px)]" onDragOver={drag(true)} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false); }}
      onDrop={(e) => { drag(false)(e); take(e.dataTransfer.files); }}>
      <input ref={input} type="file" multiple className="hidden" aria-label="Audio files" onChange={(e) => take(e.target.files)} />
      <header className="pt-safe">
        <div className="mx-auto flex max-w-[1240px] items-center gap-2 px-4 py-4 md:px-8">
          <h1 className="loose mr-auto"><Wordmark className="h-5 sm:h-6" /></h1>
          {!empty && add()}
        </div>
      </header>
      <main className="mx-auto max-w-[1240px] px-4 md:px-8">
        <HomeHint className="mb-5" />
        {offline && <p className="loose mb-5 flex items-center gap-2 text-[15px]"><CloudSlashIcon size={20} weight="fill" aria-hidden />You&apos;re offline. Books on this device still play.</p>}
        {status === "loading" && <p role="status" className="loose flex items-center gap-3 py-20 text-soft"><SpinnerGapIcon size={24} className="turning" aria-hidden />Opening your library</p>}
        {status === "error" && <div className="loose py-20"><p role="alert" className="mb-4">{error}</p><button className="btn btn-main shape shape-sm" onClick={() => void sync()}>Try again</button></div>}
        {empty && (
          <section className="shape mt-4 flex min-h-[62dvh] flex-col items-start justify-end panel p-6 sm:p-12">
            <h2 className="max-w-[14ch] text-[clamp(2.2rem,1.4rem+4vw,4.25rem)]">Bring your own books.</h2>
            <p className="mt-5 mb-8 max-w-[48ch] text-[18px]">Add an M4B, or pick all the MP3s of a book at once. Covers and chapters come along. Keep them on this device, or in the cloud for all your devices.</p>
            {add(true)}
          </section>
        )}
        {recent && !q && filter === "all" && <Continue book={recent} onOpen={() => setOpen(true)} />}
        {(books.length > 0 || running.length > 0) && (
          <>
            <div className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-3">
              <div role="group" aria-label="Show" className="filters -ml-1 flex">
                {FILTERS.map(([id, name]) => <button key={id} aria-pressed={filter === id} onClick={() => setFilter(id)} className={`btn shape shape-sm px-3.5 ${filter === id ? "btn-calm" : "text-soft"}`}>{name}</button>)}
              </div>
              <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:flex-1">
                <div role="group" aria-label="Order" className="filters -ml-1 flex">
                  {ORDERS.map(([id, name]) => <button key={id} aria-pressed={order === id} onClick={() => { setOrder(id); saved.set("order", id); }} className={`btn shape shape-sm px-3.5 ${order === id ? "btn-calm" : "text-soft"}`}>{name}</button>)}
                </div>
                <div role="group" aria-label="View" className="filters -mr-1 flex">
                  {([["grid", "Covers", SquaresFourIcon], ["list", "List", RowsIcon]] as const).map(([id, name, Icon]) => <button key={id} aria-pressed={view === id} aria-label={name} title={name} onClick={() => { setView(id); saved.set("view", id); }} className={`btn shape shape-sm w-12 px-0 ${view === id ? "btn-calm" : "text-soft"}`}><Icon size={24} weight={view === id ? "fill" : "regular"} aria-hidden /></button>)}
                </div>
              </div>
              {books.length > 8 && (
                <label className="relative ml-auto w-full sm:w-72"><span className="sr-only">Search your library</span>
                  <MagnifyingGlassIcon size={20} aria-hidden className="pointer-events-none absolute top-3.5 left-3.5" />
                  <input type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Title, author or series" className="field pl-11" /></label>
              )}
            </div>
            {apart && adding.length > 0 && <ul className={`${GRID} mb-8`}>{adding}</ul>}
            {groups.map((g) => (
              <section key={g.name} className="mb-9">
                {g.name && <h2 className="loose mb-3 text-[20px]">{g.name}</h2>}
                <ul className={view === "list" ? "rows" : GRID}>
                  {!apart && adding}
                  {g.books.map((b) => <Item key={b.id} book={b} numbered={order === "series" && g.name !== "Other books"} onOpen={() => { load(b); setOpen(true); }} onMore={() => setMore(b.id)} />)}
                </ul>
              </section>
            ))}
            {!shown.length && (q || filter !== "all") && <p className="loose py-12 text-soft">{q ? `Nothing matches "${find.trim()}".` : filter === "device" ? "Nothing on this device yet. Open a book's options to download it." : "No finished books yet."}</p>}
          </>
        )}
      </main>
      <BottomBar book={now} ready={!!data} onLibrary={home} onPlayer={() => setOpen(true)} onSettings={() => setSettings(true)} />
      <PlayerView book={now} open={open} onClose={() => setOpen(false)} onMore={() => now && setMore(now.id)} />
      {chosen && <BookDialog key={chosen.id} book={chosen} onClose={() => setMore(null)} />}
      {settings && data && <Settings onClose={() => setSettings(false)} />}
      <UploadDialog limit={data?.limit ?? 0} room={data ? data.limit - data.used - running.filter((r) => r.where === "cloud" && !data.unfinished?.some((u) => u.id === r.bookId)).reduce((n, r) => n + r.draft.size, 0) : 0} />
      {over && <div aria-hidden className="pointer-events-none fixed inset-0 z-30 grid place-items-center bg-accent text-[clamp(1.5rem,4vw,3rem)] font-semibold text-on">Drop to add</div>}
      <p role="status" className={`shape shape-sm fixed left-1/2 z-40 w-max max-w-[calc(100vw-32px)] -translate-x-1/2 bg-accent px-5 py-3 text-on bottom-[calc(var(--bar-foot)+68px)] ${reading || message ? "" : "invisible"}`}>{reading || message}</p>
    </div>
  );
}
