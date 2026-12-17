"use client";
import { api } from "./api";
import type { Job, Report } from "./download-worker";
import { createStore, reason, say } from "./store";
import type { Book, Track } from "./types";

export type Local = { state: "loading" | "partial" | "done"; have: number };
/** What this device holds, by book. A book that isn't listed is only in the library. */
export const downloads = createStore<{ books: Record<string, Local>; able: boolean; scanned: boolean }>({ books: {}, able: true, scanned: false });
/** Still only in the library. False until the device has been looked at, so nothing flashes faded first. */
export const useAway = (id: string) => downloads.use((s) => s.scanned && s.able && s.books[id]?.state !== "done");
/** Told when a book has arrived on this device, or has left it. */
export const movers = new Set<(id: string, here: boolean) => void>();

const workers = new Map<string, Worker>();
/** Being copied in, and not in the library yet: the scan must leave these alone. */
const arriving = new Set<string>();
const mark = (id: string, l: Local | null) => {
  const { [id]: _old, ...rest } = downloads.get().books;
  downloads.set({ books: l ? { ...rest, [id]: l } : rest });
};
const folder = async (create = false) => (await navigator.storage.getDirectory()).getDirectoryHandle("books", { create });

/** Looks at what is on the device, and clears out books that are no longer in the library. */
export async function scan(books: Book[], known: boolean) {
  if (!navigator.storage?.getDirectory) return downloads.set({ able: false, scanned: true });
  let dir: FileSystemDirectoryHandle;
  try { dir = await folder(true); } catch { return downloads.set({ able: false, scanned: true }); }
  for await (const [id, entry] of (dir as unknown as { entries(): AsyncIterable<[string, FileSystemDirectoryHandle]> }).entries()) {
    if (workers.has(id) || arriving.has(id)) continue;
    const book = books.find((b) => b.id === id);
    if (!book) { if (known) await dir.removeEntry(id, { recursive: true }).catch(() => {}); continue; }
    let have = 0, whole = true;
    for (const t of book.tracks) {
      const size = await entry.getFileHandle(t.id).then((h) => h.getFile()).then((f) => f.size, () => 0);
      have += size;
      whole &&= size === t.size;
    }
    if (!workers.has(id)) mark(id, have || whole ? { state: whole ? "done" : "partial", have } : null);
  }
  downloads.set({ scanned: true });
}

export async function download(book: Book) {
  if (workers.has(book.id)) return;
  const had = downloads.get().books[book.id]?.have ?? 0;
  const worker = new Worker(new URL("./download-worker.ts", import.meta.url), { type: "module" });
  workers.set(book.id, worker);
  mark(book.id, { state: "loading", have: had });
  const stop = (l: Local | null) => { worker.terminate(); workers.delete(book.id); mark(book.id, l); };
  const pause = () => stop({ state: "partial", have: downloads.get().books[book.id]?.have ?? 0 });
  try {
    // Asks the browser not to clear the audio when the disk gets tight.
    void navigator.storage.persist?.();
    const { urls } = await api<{ urls: Record<string, string> }>(`/api/books/${book.id}/urls`);
    if (workers.get(book.id) !== worker) return;
    worker.onmessage = ({ data }: MessageEvent<Report>) => {
      if ("have" in data) return mark(book.id, { state: "loading", have: data.have });
      if ("done" in data) { stop({ state: "done", have: book.size }); movers.forEach((fn) => fn(book.id, true)); return say(`${book.title} is on this device.`); }
      pause();
      say(data.error === "full" ? "This device is out of space. Offload a book and try again."
        : data.error === "network" ? "The download stopped. Resume it when you're back online." : "The download didn't work. Try again.");
    };
    worker.onerror = () => { pause(); say("The download didn't work. Try again."); };
    worker.postMessage({ bookId: book.id, files: book.tracks.map((t) => ({ name: t.id, size: t.size, url: urls[t.id] })) } satisfies Job);
  } catch (e) { pause(); say(reason(e)); }
}

/** Copies files the listener picked into the app's own storage. Nothing leaves the device. Call `arrived` once the book is in the library. */
export function bringIn(id: string, files: { name: string; size: number; blob: Blob }[], signal: AbortSignal, onHave: (n: number) => void) {
  void navigator.storage.persist?.();
  arriving.add(id);
  return new Promise<void>((done, no) => {
    const worker = new Worker(new URL("./download-worker.ts", import.meta.url), { type: "module" });
    const end = (e?: Error) => { worker.terminate(); signal.removeEventListener("abort", quit); if (e) no(e); else done(); };
    const quit = () => end(new DOMException("", "AbortError"));
    signal.addEventListener("abort", quit);
    worker.onmessage = ({ data }: MessageEvent<Report>) => {
      if ("have" in data) onHave(data.have);
      else if ("done" in data) end();
      else end(new Error(data.error === "full" ? "This device is out of space. Free some up and try again." : "The file couldn't be copied. Try again."));
    };
    worker.onerror = () => end(new Error("The file couldn't be copied. Try again."));
    worker.postMessage({ bookId: id, files } satisfies Job);
  });
}
export function arrived(id: string, size: number) {
  arriving.delete(id);
  mark(id, { state: "done", have: size });
  movers.forEach((fn) => fn(id, true));
}

export function pauseDownload(id: string) {
  workers.get(id)?.terminate();
  workers.delete(id);
  mark(id, { state: "partial", have: downloads.get().books[id]?.have ?? 0 });
}

/** Takes the audio off this device. The book stays in the library. */
export async function offload(id: string) {
  arriving.delete(id);
  workers.get(id)?.terminate();
  workers.delete(id);
  for (let tries = 0; ; tries++) {
    try { await (await folder(true)).removeEntry(id, { recursive: true }); break; } catch (e) {
      if ((e as Error).name === "NotFoundError") break;
      // A worker that was just stopped can hold its file for a moment.
      if (tries > 5) return say("The book couldn't be taken off this device. Try again.");
      await new Promise((r) => setTimeout(r, 200));
    }
  }
  mark(id, null);
  movers.forEach((fn) => fn(id, false));
}

export async function wipe() {
  workers.forEach((w) => w.terminate());
  workers.clear();
  await navigator.storage?.getDirectory?.().then((root) => root.removeEntry("books", { recursive: true })).catch(() => {});
  downloads.set({ books: {} });
}

/** The file on this device, if all of it is here. */
export async function localFile(bookId: string, t: Track): Promise<Blob | null> {
  try {
    const file = await (await (await (await folder()).getDirectoryHandle(bookId)).getFileHandle(t.id)).getFile();
    return file.size === t.size ? file.slice(0, file.size, t.mime) : null;
  } catch { return null; }
}
