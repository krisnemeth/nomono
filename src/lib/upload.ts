"use client";
import type { IAudioMetadata } from "music-metadata";
import { api } from "./api";
import { arrived, bringIn, downloads, offload } from "./downloads";
import { library, loadLibrary } from "./library";
import { createStore, reason } from "./store";
import type { Book, Chapter, NewBook } from "./types";

type Part = { file: File; mime: string; duration: number };
export type Draft = { id: string; title: string; author: string; narrator: string; series: string | null; part: number | null; art: Blob | null; coverUrl: string | null; chapters: Chapter[]; files: Part[]; size: number;
  /** The library already has this very book, so its files only need a place on this device. */
  match: Book | null };
export type Where = "device" | "cloud";
export type Running = { draft: Draft; where: Where; sent: number; state: "queued" | "sending" | "failed"; error: string; bookId: string | null };

export const uploads = createStore<{ reading: string; drafts: Draft[]; skipped: string[]; running: Running[] }>({ reading: "", drafts: [], skipped: [], running: [] });

const MIME: Record<string, string> = { m4b: "audio/mp4", m4a: "audio/mp4", mp4: "audio/mp4", mp3: "audio/mpeg", aac: "audio/aac", flac: "audio/flac", ogg: "audio/ogg", opus: "audio/ogg", wav: "audio/wav" };
const PART = 16 * 1024 * 1024, WIDE = 3;
const ext = (f: File) => f.name.split(".").pop()!.toLowerCase();
const bare = (name: string) => name.replace(/\.[^.]+$/, "").replace(/_/g, " ").trim();
const byName = new Intl.Collator(undefined, { numeric: true }).compare;

/** Asks the browser itself, which also proves that it can play the file. */
const measure = (f: File) => new Promise<number | null>((done, no) => {
  const a = new Audio(), url = URL.createObjectURL(f);
  const end = (n: number | null) => { clearTimeout(late); a.removeAttribute("src"); URL.revokeObjectURL(url); if (n === null || (Number.isFinite(n) && n > 0)) done(n); else no(new Error()); };
  // A phone saving power may not load anything by itself. The tags know the length too.
  const late = setTimeout(() => end(null), 8000);
  a.preload = "metadata";
  a.onloadedmetadata = () => end(a.duration);
  a.onerror = () => end(0);
  a.src = url;
});

/** A square-ish JPEG, small enough to keep in the database. */
export async function shrink(picture: Blob): Promise<Blob | null> {
  try {
    const img = await createImageBitmap(picture), k = Math.min(1, 900 / Math.max(img.width, img.height));
    const c = Object.assign(document.createElement("canvas"), { width: Math.round(img.width * k), height: Math.round(img.height * k) });
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    return await new Promise((done) => c.toBlob(done, "image/jpeg", 0.86));
  } catch { return null; }
}

type Read = Part & { meta: IAudioMetadata | null };

function toChapters(files: Read[]): Chapter[] {
  const out: Chapter[] = [];
  let from = 0;
  for (const { file, meta, duration } of files) {
    const own = meta?.common.chapters ?? [];
    if (own.length) for (const c of own) out.push({ title: c.title?.trim() || `Chapter ${out.length + 1}`, start: from + c.start / (c.timeScale ?? 1) });
    else if (files.length > 1) out.push({ title: meta?.common.title?.trim() || bare(file.name), start: from });
    from += duration;
  }
  // Some files start their first chapter a moment in. Nothing should sit outside every chapter.
  if (out.length) out[0].start = 0;
  return out.filter((c) => c.start < from);
}

/** Some files say which series they belong to. The rest is looked up later. */
function toSeries(meta: IAudioMetadata | null | undefined): Pick<Draft, "series" | "part"> {
  const tags = Object.values(meta?.native ?? {}).flat(), own = (name: RegExp) => { const v = tags.find((t) => name.test(t.id))?.value; return typeof v === "string" ? v.trim() : ""; };
  const series = own(/:SERIES$/i) || meta?.common.movement?.trim() || "", part = parseFloat(own(/:SERIES-PART$/i) || String(meta?.common.movementNumber ?? ""));
  return series && part > 0 ? { series, part } : { series: null, part: null };
}

/** Files from one album, or else one folder, make one book. An .m4b is a whole book by itself unless its album says otherwise. */
export async function read(list: File[]) {
  const { parseBlob } = await import("music-metadata");
  const groups = new Map<string, Read[]>(), skipped: string[] = [];
  const audio = list.filter((f) => !f.name.startsWith("."));
  for (const [i, file] of audio.entries()) {
    uploads.set({ reading: audio.length > 1 ? `Reading file ${i + 1} of ${audio.length}` : "Reading the file" });
    const kind = ext(file);
    if (kind === "aax" || kind === "aa" || kind === "aaxc") { skipped.push(`${file.name} is locked by Audible, so it can't be played here.`); continue; }
    if (!MIME[kind]) { if (/^(audio|video)\//.test(file.type)) skipped.push(`${file.name} isn't a kind of audio nomono knows.`); continue; }
    try {
      const [measured, meta] = await Promise.all([measure(file), parseBlob(file, { includeChapters: true }).catch(() => null)]);
      const duration = measured ?? meta?.format.duration;
      if (!duration) throw new Error();
      const album = meta?.common.album?.trim(), dir = file.webkitRelativePath.split("/").slice(0, -1).join("/");
      const key = album ? `album ${album}` : kind === "m4b" ? `file ${i}` : `folder ${dir}`;
      groups.set(key, [...(groups.get(key) ?? []), { file, mime: MIME[kind], duration, meta }]);
    } catch { skipped.push(`${file.name} can't be played by this browser.`); }
  }
  // Pictures and text that come along with a book are passed over, unless there was nothing else.
  if (!groups.size && !skipped.length) skipped.push("There's no audio here that nomono can play. It takes M4B, M4A, MP3, AAC, FLAC, OGG, Opus and WAV.");
  const drafts: Draft[] = [];
  for (const files of groups.values()) {
    const at = (r: Read) => (r.meta?.common.discNumber ?? 1) * 10_000 + (r.meta?.common.trackNumber ?? 0);
    const numbered = new Set(files.map(at)).size === files.length;
    files.sort((a, b) => (numbered && at(a) - at(b)) || byName(a.file.webkitRelativePath || a.file.name, b.file.webkitRelativePath || b.file.name));
    const c = files.find((f) => f.meta)?.meta?.common, art = files.flatMap((f) => f.meta?.common.picture ?? [])[0];
    const cover = art ? await shrink(new Blob([new Uint8Array(art.data)], { type: art.format })) : null;
    const dir = files[0].file.webkitRelativePath.split("/").slice(-2)[0];
    const match = library.get().data?.books.find((b) => b.tracks.length === files.length && b.tracks.every((t, i) => t.size === files[i].file.size)) ?? null;
    if (match && (!downloads.get().able || downloads.get().books[match.id]?.state === "done")) { skipped.push(`${match.title} is already ${downloads.get().able ? "on this device" : "in your library"}.`); continue; }
    drafts.push({
      match,
      id: crypto.randomUUID(), files: files.map(({ file, mime, duration }) => ({ file, mime, duration })), size: files.reduce((n, f) => n + f.file.size, 0),
      title: (c?.album || (files.length === 1 && c?.title) || (files.length > 1 && dir) || bare(files[0].file.name)).replace(/\s*\((un)?abridged\)\s*$/i, ""),
      author: c?.albumArtist || c?.artist || "", narrator: c?.composers?.join(", ") ?? "",
      ...toSeries(files.find((f) => f.meta)?.meta), art: cover, coverUrl: cover && URL.createObjectURL(cover), chapters: toChapters(files),
    });
  }
  uploads.set({ reading: "", drafts, skipped });
}

const patch = (id: string, p: Partial<Running>) => uploads.set({ running: uploads.get().running.map((r) => (r.draft.id === id ? { ...r, ...p } : r)) });
const drop = (id: string) => uploads.set({ running: uploads.get().running.filter((r) => r.draft.id !== id) });
export const closeDrafts = () => uploads.set({ drafts: [], skipped: [] });

export const leaveOut = (id: string) => uploads.set({ drafts: uploads.get().drafts.filter((d) => d.id !== id) });

/** No `accept`: an iPhone greys out .m4b files whatever audio types are listed, so `read` sorts them out instead. Opens inside whatever dialog is on top: everything behind it can't be used. */
export function pickFiles() {
  const i = Object.assign(document.createElement("input"), { type: "file", multiple: true, hidden: true });
  i.onchange = () => { if (i.files?.length) void read([...i.files]); i.remove(); };
  i.oncancel = () => i.remove();
  ([...document.querySelectorAll("dialog[open]")].at(-1) ?? document.body).append(i);
  i.click();
}

export function enqueue(drafts: Draft[], where: Where) {
  uploads.set({ drafts: [], skipped: [], running: [...uploads.get().running, ...drafts.map((draft) => ({ draft, where: draft.match ? "device" as const : where, sent: 0, state: "queued" as const, error: "", bookId: null }))] });
  void run();
}
export function retry(id: string) { patch(id, { state: "queued", error: "" }); void run(); }

let stop: AbortController | null = null, current = "";
export function cancel(r: Running) {
  if (current === r.draft.id) stop?.abort();
  drop(r.draft.id);
  const held = kept.get(r.draft.id);
  if (held) { kept.delete(r.draft.id); void offload(held.id); }
  if (r.bookId) void api(`/api/books/${r.bookId}`, { method: "DELETE" }).then(loadLibrary).catch(() => { /* it shows up under Storage, and the server sweeps it up a day later */ });
}

/** XHR, because fetch can't say how much has been sent. */
const send = (url: string, body: Blob, signal: AbortSignal, onSent: (n: number) => void) => new Promise<void>((done, no) => {
  const x = new XMLHttpRequest(), quit = () => x.abort();
  x.open("PUT", url);
  x.upload.onprogress = (e) => onSent(e.loaded);
  x.onload = () => (x.status < 300 ? (onSent(body.size), done()) : no(new Error("The upload was refused. Try again.")));
  x.onerror = () => no(new Error("The connection dropped. Try again when you're back online."));
  x.onabort = () => no(new DOMException("", "AbortError"));
  x.onloadend = () => signal.removeEventListener("abort", quit);
  signal.addEventListener("abort", quit);
  x.send(body);
});

/** Parts that have landed, so a retry doesn't send them again. */
const landed = new Map<string, { tracks: string[]; parts: Set<string> }>();

async function upload(r: Running, signal: AbortSignal) {
  const { draft } = r;
  let { bookId } = r;
  if (!bookId || !landed.has(draft.id)) {
    const made = await api<{ id: string; tracks: string[] }>("/api/books", { method: "POST", json: {
      title: draft.title, author: draft.author, narrator: draft.narrator, series: draft.series, part: draft.part, chapters: draft.chapters,
      tracks: draft.files.map(({ file, mime, duration }) => ({ name: file.name, mime, size: file.size, duration })),
    } satisfies NewBook });
    bookId = made.id;
    landed.set(draft.id, { tracks: made.tracks, parts: new Set() });
    patch(draft.id, { bookId });
    if (signal.aborted) { void api(`/api/books/${bookId}`, { method: "DELETE" }).catch(() => {}); return; }
    if (draft.art) await api(`/api/books/${bookId}/cover`, { method: "PUT", body: draft.art, signal });
  }
  const { tracks, parts } = landed.get(draft.id)!, moving = new Map<string, number>();
  const jobs = draft.files.flatMap(({ file }, t) => Array.from({ length: Math.ceil(file.size / PART) }, (_, p) => ({ t, p, key: `${t}:${p}`, blob: file.slice(p * PART, (p + 1) * PART) })));
  let solid = jobs.filter((j) => parts.has(j.key)).reduce((n, j) => n + j.blob.size, 0);
  const report = () => patch(draft.id, { sent: solid + [...moving.values()].reduce((a, b) => a + b, 0) });
  const todo = jobs.filter((j) => !parts.has(j.key));
  await Promise.all(Array.from({ length: WIDE }, async () => {
    for (let j = todo.shift(); j; j = todo.shift()) {
      const { key, blob } = j;
      for (let tries = 0; ; tries++) {
        try {
          signal.throwIfAborted();
          const { urls: [url] } = await api<{ urls: string[] }>(`/api/books/${bookId}/parts`, { method: "POST", json: { track: tracks[j.t], parts: [j.p + 1] }, signal });
          await send(url, blob, signal, (n) => { moving.set(key, n); report(); });
          break;
        } catch (e) {
          moving.delete(key);
          if (signal.aborted || tries >= 3) { todo.length = 0; throw e; }
          await new Promise((ok) => setTimeout(ok, 1000 * 2 ** tries));
        }
      }
      moving.delete(key);
      parts.add(key);
      solid += blob.size;
      report();
    }
  }));
  await api(`/api/books/${bookId}/complete`, { method: "POST", signal });
}

/** Books being kept on this device, with the ids their files have here. */
const kept = new Map<string, { id: string; tracks: string[]; copied: boolean }>();

async function keep({ draft }: Running, signal: AbortSignal) {
  const { match } = draft;
  const held = kept.get(draft.id) ?? { id: match?.id ?? crypto.randomUUID(), tracks: match?.tracks.map((t) => t.id) ?? draft.files.map(() => crypto.randomUUID()), copied: false };
  kept.set(draft.id, held);
  if (!held.copied) await bringIn(held.id, draft.files.map(({ file }, i) => ({ name: held.tracks[i], size: file.size, blob: file })), signal, (sent) => patch(draft.id, { sent }));
  held.copied = true;
  if (!match) {
    await api("/api/books", { method: "POST", signal, json: {
      title: draft.title, author: draft.author, narrator: draft.narrator, series: draft.series, part: draft.part, chapters: draft.chapters, device: { id: held.id, tracks: held.tracks },
      tracks: draft.files.map(({ file, mime, duration }) => ({ name: file.name, mime, size: file.size, duration })),
    } satisfies NewBook });
    patch(draft.id, { bookId: held.id });
    if (draft.art) await api(`/api/books/${held.id}/cover`, { method: "PUT", body: draft.art, signal });
  }
  signal.throwIfAborted();
  await loadLibrary();
  arrived(held.id, draft.size);
  kept.delete(draft.id);
}

let busy = false;
async function run() {
  if (busy) return;
  busy = true;
  const warn = (e: BeforeUnloadEvent) => e.preventDefault();
  addEventListener("beforeunload", warn);
  const lock = await navigator.wakeLock?.request("screen").catch(() => null);
  for (let r = uploads.get().running.find((x) => x.state === "queued"); r; r = uploads.get().running.find((x) => x.state === "queued")) {
    const { id } = r.draft;
    stop = new AbortController();
    current = id;
    const { signal } = stop;
    patch(id, { state: "sending" });
    try {
      if (r.where === "device") await keep(r, signal); else await upload(r, signal);
      if (!signal.aborted) { if (r.where === "cloud") await loadLibrary(); landed.delete(id); drop(id); if (r.draft.coverUrl) URL.revokeObjectURL(r.draft.coverUrl); }
    } catch (e) { if (!signal.aborted) patch(id, { state: "failed", error: reason(e) }); }
  }
  current = "";
  void lock?.release();
  removeEventListener("beforeunload", warn);
  busy = false;
}
