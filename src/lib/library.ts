"use client";
import { api, Offline } from "./api";
import { localFile } from "./downloads";
import { createStore, reason, saved, say } from "./store";
import type { Book, Bookmark, Library, Progress } from "./types";

type State = { status: "loading" | "ready" | "error"; error: string; offline: boolean; data: Library | null };
export const library = createStore<State>({ status: "loading", error: "", offline: false, data: null });

/** A change made on this device that the server hasn't heard about yet. */
type Pending = { method: string; url: string; json?: unknown };
type LocalProgress = Record<string, Progress>;

const put = (data: Library) => { library.set({ data }); saved.set("library", data); };
const edit = (fn: (d: Library) => Partial<Library>) => { const d = library.get().data; if (d) put({ ...d, ...fn(d) }); };
/** A copy of the library saved by an older version doesn't say. Those books were all in the cloud. */
export const inCloud = (b: { cloud?: boolean }) => b.cloud !== false;
export const findBook = (id: string | null) => library.get().data?.books.find((b) => b.id === id);

/** The saved copy shows at once and is all there is offline; the server's follows. */
export async function loadLibrary() {
  const copy = saved.get<Library | null>("library", null);
  if (copy && !library.get().data) library.set({ status: "ready", data: copy });
  try {
    await flush();
    const fresh = await api<Library>("/api/library", { cache: "no-store" });
    if (copy && copy.user.id !== fresh.user.id) saved.clear();
    const local = saved.get<LocalProgress>("progress", {});
    for (const b of fresh.books) {
      const mine = local[b.id];
      if (mine && mine.at > (b.progress?.at ?? 0)) { b.progress = mine; void sendProgress(b.id, mine); }
    }
    put(fresh);
    library.set({ status: "ready", offline: false });
    void findSeries();
  } catch (e) {
    if (library.get().data) library.set({ offline: e instanceof Offline });
    else library.set({ status: "error", error: reason(e) });
  }
}

let finding = false;
/** New books get their series looked up once. It happens quietly: without it, they're just in no series. */
async function findSeries() {
  if (finding || !library.get().data?.books.some((b) => b.series === null)) return;
  finding = true;
  try {
    for (let more = true; more;) {
      const r = await api<{ found: Pick<Book, "id" | "series" | "part">[]; more: boolean }>("/api/series", { method: "POST" });
      edit((d) => ({ books: d.books.map((b) => ({ ...b, ...r.found.find((f) => f.id === b.id) })) }));
      more = r.more && r.found.length > 0;
    }
  } catch { /* the next load tries again */ } finally { finding = false; }
}

const sendProgress = (id: string, p: Progress, keepalive = false) =>
  api(`/api/books/${id}/progress`, { method: "PUT", json: p, keepalive }).catch(() => { /* kept here, and sent on the next load */ });

/** Always saved on the device; `send` also tells the server. */
export function saveProgress(id: string, position: number, opts: { finished?: boolean; send?: boolean; leaving?: boolean } = {}) {
  const p: Progress = { position, finished: opts.finished ?? false, at: Date.now() };
  saved.set("progress", { ...saved.get<LocalProgress>("progress", {}), [id]: p });
  if (!opts.send) return;
  edit((d) => ({ books: d.books.map((b) => (b.id === id ? { ...b, progress: p } : b)) }));
  void sendProgress(id, p, opts.leaving);
}
/** Where the listener is: newer on this device than in the library while a book is playing. */
export function progressOf(b: Book): Progress | null {
  const mine = saved.get<LocalProgress>("progress", {})[b.id];
  return mine && mine.at > (b.progress?.at ?? 0) ? mine : b.progress;
}

let flushing: Promise<void> | null = null;
/** Sends what was done offline, oldest first. */
function flush() {
  return (flushing ??= (async () => {
    for (let list = saved.get<Pending[]>("pending", []); list.length; list = saved.get<Pending[]>("pending", [])) {
      const { method, url, json } = list[0];
      try { await api(url, { method, json }); } catch (e) { if (e instanceof Offline) throw e; }
      saved.set("pending", saved.get<Pending[]>("pending", []).slice(1));
    }
  })().finally(() => { flushing = null; }));
}
const later = (p: Pending) => { saved.set("pending", [...saved.get<Pending[]>("pending", []), p]); void flush().catch(() => {}); };

export function addBookmark(bookId: string, position: number, note: string) {
  const mark: Bookmark = { id: crypto.randomUUID(), bookId, position, note, at: Date.now() };
  edit((d) => ({ bookmarks: [...d.bookmarks, mark].sort((a, b) => a.position - b.position) }));
  later({ method: "POST", url: `/api/books/${bookId}/bookmarks`, json: mark });
}
export function removeBookmark(id: string) {
  edit((d) => ({ bookmarks: d.bookmarks.filter((m) => m.id !== id) }));
  later({ method: "DELETE", url: `/api/bookmarks/${id}` });
}

export async function editBook(id: string, change: Pick<Book, "title" | "author" | "narrator" | "series" | "part">, picture: Blob | null) {
  await api(`/api/books/${id}`, { method: "PATCH", json: change });
  const cover = picture && (await api<{ cover: string }>(`/api/books/${id}/cover`, { method: "PUT", body: picture })).cover;
  edit((d) => ({ books: d.books.map((b) => (b.id === id ? { ...b, ...change, cover: cover ?? b.cover } : b)) }));
  if (change.series === null) void findSeries();
}
/** Frees the book's room in the cloud. The copy on this device becomes the only one. */
export async function dropCloud(b: Book) {
  for (const t of b.tracks) if (!(await localFile(b.id, t))) throw new Error("Download the whole book to this device first.");
  await api(`/api/books/${b.id}/cloud`, { method: "DELETE" });
  edit((d) => ({ books: d.books.map((x) => (x.id === b.id ? { ...x, cloud: false } : x)), used: d.used - b.size }));
  say(`${b.title} is now only on this device.`);
}
export async function deleteBook(b: { id: string; title: string; size: number }) {
  await api(`/api/books/${b.id}`, { method: "DELETE" });
  edit((d) => ({ books: d.books.filter((x) => x.id !== b.id), bookmarks: d.bookmarks.filter((m) => m.bookId !== b.id), unfinished: (d.unfinished ?? []).filter((x) => x.id !== b.id), used: d.used - (inCloud(d.books.find((x) => x.id === b.id) ?? {}) ? b.size : 0) }));
  say(`${b.title} is deleted.`);
}
