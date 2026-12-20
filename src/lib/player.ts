"use client";
import { api } from "./api";
import { downloads, localFile, movers } from "./downloads";
import { findBook, inCloud, progressOf, saveProgress } from "./library";
import { createStore, reason, saved } from "./store";
import type { Book, Chapter } from "./types";

export type Sleep = { kind: "time"; left: number } | { kind: "chapter"; end: number };
type State = { bookId: string | null; position: number; playing: boolean; waiting: boolean; rate: number; sleep: Sleep | null; error: string;
  /** The listener asked to hear this book without downloading it. */
  stream: boolean };
export const player = createStore<State>({ bookId: null, position: 0, playing: false, waiting: false, rate: 1, sleep: null, error: "", stream: false });

const FADE = 8, SAVE_EVERY = 5_000, SEND_EVERY = 20_000, LINKS_LAST = 20 * 3600_000;
let audio: HTMLAudioElement | null = null;
let book: Book | null = null, index = -1, blobUrl = "";
/** `turn` goes up with every new source, so a slow answer for an old one is dropped. */
let turn = 0, srcTurn = 0, retried = false, wanted = false;
/**
 * Where the element still has to go in its file, or null once it is there. An iPhone loads no sound until play is pressed, and a jump made
 * before that never ends and blocks every later one. So a jump waits here for sound, and until it lands the element's own time means nothing.
 */
let aim: number | null = null, asked = false, reloads = 0, watch: ReturnType<typeof setTimeout>;
let pausedAt: number | null = null, savedAt = 0, sentAt = 0, tickAt = 0;
const links = new Map<string, { urls: Record<string, string>; at: number }>();

const offset = (b: Book, i: number) => b.tracks.slice(0, i).reduce((n, t) => n + t.duration, 0);
export const chapterAt = (chapters: Chapter[], position: number) => {
  let i = 0;
  while (i + 1 < chapters.length && chapters[i + 1].start <= position + 0.25) i++;
  return i;
};
export const chapterEnd = (b: Book, i: number) => b.chapters[i + 1]?.start ?? b.duration;
/** Seconds until the sleep timer stops the book, as heard: faster listening gets there sooner. */
export const sleepLeft = (s: Pick<State, "sleep" | "position" | "rate">) => !s.sleep ? null : s.sleep.kind === "time" ? Math.max(0, s.sleep.left) : Math.max(0, (s.sleep.end - s.position) / s.rate);

/** The stretch a slider covers: the chapter being played, or the whole book when it has no chapters. */
export function stretch(b: Book, position: number) {
  if (b.chapters.length < 2) return { i: 0, start: 0, end: b.duration, title: b.title };
  const i = chapterAt(b.chapters, position);
  return { i, start: b.chapters[i].start, end: chapterEnd(b, i), title: b.chapters[i].title || `Chapter ${i + 1}` };
}

async function source(b: Book, i: number) {
  const t = b.tracks[i], file = await localFile(b.id, t);
  if (file) return URL.createObjectURL(file);
  if (!inCloud(b)) throw new Error("This book's file isn't on this device. Choose it again to listen.");
  // Every stream counts against the monthly traffic, so it only happens when asked for.
  if (!player.get().stream && downloads.get().able) throw new Error("Download this book to play it.");
  let known = links.get(b.id);
  if (!known || Date.now() - known.at > LINKS_LAST) {
    known = { ...(await api<{ urls: Record<string, string> }>(`/api/books/${b.id}/urls`)), at: Date.now() };
    links.set(b.id, known);
  }
  return known.urls[t.id];
}

function element() {
  if (audio) return audio;
  const a = audio = new Audio();
  a.preload = "auto";
  a.addEventListener("timeupdate", tick);
  for (const e of ["loadeddata", "canplay", "playing", "seeked"]) a.addEventListener(e, land);
  a.addEventListener("play", () => { tickAt = Date.now(); player.set({ playing: true, error: "" }); });
  a.addEventListener("playing", () => { retried = false; player.set({ waiting: false }); });
  a.addEventListener("waiting", () => player.set({ waiting: true }));
  a.addEventListener("canplay", () => player.set({ waiting: false }));
  a.addEventListener("pause", () => {
    // Between two files the element pauses by itself. That isn't the listener stopping.
    if (wanted || a.ended) return;
    stopped();
  });
  a.addEventListener("ended", () => {
    if (!book) return;
    if (index + 1 < book.tracks.length) return void open(index + 1, 0);
    wanted = false;
    player.set({ playing: false, position: book.duration, sleep: null });
    saveProgress(book.id, book.duration, { finished: true, send: true });
  });
  a.addEventListener("error", () => {
    if (!book || !a.src) return;
    // A link that ran out, or a file that was just offloaded: look the source up again, once.
    links.delete(book.id);
    if (!retried) { retried = true; return void open(index, Math.max(0, player.get().position - offset(book, index))); }
    fail(navigator.onLine ? "This file couldn't be played. Try again." : "You're offline, and this book isn't on this device.");
  });
  addEventListener("pagehide", () => { if (book && player.get().playing) saveProgress(book.id, player.get().position, { send: true, leaving: true }); });
  // Any pause that comes from outside, such as a phone call, ends up in the "pause" event with `wanted` still set.
  a.addEventListener("pause", () => setTimeout(() => { if (wanted && a.paused && !a.ended && a.readyState > 2 && !player.get().waiting) { wanted = false; stopped(); } }, 300));
  movers.add((id, here) => {
    if (book?.id !== id) return;
    // Arrived while streaming: carry on from the device. Gone: the next press on play looks for it again.
    if (here) { if (srcTurn === turn && !blobUrl) void open(index, Math.max(0, player.get().position - offset(book, index))); } else if (blobUrl) { pause(); turn++; }
  });
  media();
  return a;
}

function stopped() {
  pausedAt = Date.now();
  player.set({ playing: false, waiting: false });
  if (book) saveProgress(book.id, player.get().position, { send: true });
}

function fail(error: string) {
  // Nobody asked for sound yet, so there's nothing to report. Pressing play tries again.
  player.set({ playing: false, waiting: false, error: wanted ? error : "" });
  wanted = false;
}

async function open(i: number, at: number) {
  if (!book) return;
  const a = element(), b = book, mine = ++turn;
  index = i;
  aim = null;
  player.set({ waiting: wanted });
  try {
    const url = await source(b, i);
    if (mine !== turn) return;
    if (blobUrl) URL.revokeObjectURL(blobUrl);
    blobUrl = url.startsWith("blob:") ? url : "";
    a.src = url;
    srcTurn = mine;
    goTo(at);
    a.playbackRate = a.defaultPlaybackRate = player.get().rate;
    if (wanted) await a.play();
  } catch (e) {
    if (mine !== turn || (e as Error).name === "AbortError") return;
    // The browser wants a fresh tap before it makes a sound. Everything is loaded, so the next one works.
    fail((e as Error).name === "NotAllowedError" ? "" : (e as Error).name === "NotSupportedError" ? player.get().error : reason(e));
  }
}

/** Sends the element to a time in its file, as soon as it can go there. */
function goTo(at: number) {
  aim = at > 0 || (audio && audio.currentTime > 0) ? at : null;
  asked = false;
  land();
}

function land() {
  const a = audio;
  if (!a || aim === null || srcTurn !== turn || a.readyState < 2) return;
  if (!asked) {
    asked = true;
    aim = Math.min(aim, Math.max(0, a.duration - 0.5));
    a.currentTime = aim;
    guard();
  } else if (!a.seeking && a.currentTime > aim - 1 && a.currentTime < aim + 10) {
    aim = null;
    reloads = 0;
    clearTimeout(watch);
  }
}

/** A jump that doesn't land gets a fresh copy of the file. Better to stop than to play on from the wrong place. */
function guard() {
  clearTimeout(watch);
  const mine = turn;
  watch = setTimeout(() => {
    if (mine !== turn || aim === null || !asked || !wanted) return;
    if (reloads++ < 2) return void open(index, aim);
    reloads = 0;
    turn++;
    audio?.pause();
    fail("The book didn't get to your place. Press play to try again.");
  }, blobUrl ? 4_000 : 30_000);
}

function tick() {
  land();
  const s = player.get();
  // While it's paused the place is ours: a phone that clears the sound from memory puts the element back at 0.
  if (!book || !audio || srcTurn !== turn || !s.playing) return;
  const position = aim !== null || audio.seeking ? s.position : offset(book, index) + audio.currentTime, now = Date.now();
  let sleep = s.sleep;
  if (sleep) {
    const left = sleep.kind === "time" ? (sleep = { kind: "time", left: sleep.left - (now - tickAt) / 1000 }).left : (sleep.end - position) / s.rate;
    audio.volume = Math.min(1, Math.max(0.05, left / FADE));
    if (left <= 0) {
      player.set({ position, sleep: null });
      // Right away: a locked phone can freeze the app as soon as the sound stops.
      saveProgress(book.id, position, { send: true, leaving: true });
      pause();
      audio.volume = 1;
      return;
    }
  }
  tickAt = now;
  player.set({ position, sleep });
  if (now - savedAt > SAVE_EVERY) {
    savedAt = now;
    const send = now - sentAt > SEND_EVERY;
    if (send) sentAt = now;
    saveProgress(book.id, position, { send });
  }
  mediaPosition();
}

/** Puts a book on the player, where the listener left it. Does nothing if it's already there. */
export function load(b: Book) {
  if (book?.id === b.id) { book = b; return; }
  if (book && player.get().playing) saveProgress(book.id, player.get().position, { send: true });
  wanted = false;
  audio?.pause();
  book = b;
  // The element still holds the last book. Its first file isn't this one's.
  index = -1;
  const p = progressOf(b), position = p?.finished ? 0 : Math.min(p?.position ?? 0, b.duration);
  pausedAt = p && !p.finished ? p.at : null;
  retried = false;
  player.set({ bookId: b.id, position, playing: false, waiting: false, sleep: null, error: "", stream: false, rate: saved.get<Record<string, number>>("rates", {})[b.id] ?? saved.get("rate", 1) });
  saved.set("last", b.id);
  mediaPosition();
  place(position);
}

function place(position: number) {
  if (!book) return;
  let i = 0;
  while (i + 1 < book.tracks.length && offset(book, i + 1) <= position) i++;
  const at = position - offset(book, i);
  if (i === index && srcTurn === turn && audio && !audio.error) return goTo(at);
  void open(i, at);
}

export function play() {
  if (!book) return;
  wanted = true;
  let { position } = player.get();
  if (position >= book.duration - 1) position = 0;
  // After a break, back up a little to pick up the thread: the longer the break, the further.
  const away = pausedAt ? (Date.now() - pausedAt) / 60_000 : 0;
  const back = away > 1440 ? 30 : away > 60 ? 15 : away > 5 ? 5 : 0;
  pausedAt = null;
  const start = Math.max(0, position - back);
  const a = element(), moved = start !== player.get().position;
  if (moved) player.set({ position: start });
  if (srcTurn !== turn || a.error) { retried = false; return place(start); }
  // Not where we left it: a phone that cleared the sound from memory starts the file over.
  if (moved || (aim === null && Math.abs(offset(book, index) + a.currentTime - start) > 1)) {
    place(start);
    if (srcTurn !== turn) return;
  }
  if (aim !== null && asked) guard();
  player.set({ waiting: a.readyState < 3 });
  a.play().catch((e) => { if (e.name !== "AbortError" && e.name !== "NotSupportedError") fail(e.name === "NotAllowedError" ? "" : reason(e)); });
}

/** Plays a book that isn't on this device. */
export function stream(b: Book) {
  load(b);
  player.set({ stream: true });
  play();
}

/** Safari's own list of speakers. */
export const canAirplay = () => "WebKitPlaybackTargetAvailabilityEvent" in window;
export const airplay = () => (element() as HTMLAudioElement & { webkitShowPlaybackTargetPicker?: () => void }).webkitShowPlaybackTargetPicker?.();

export function pause() {
  wanted = false;
  if (audio && !audio.paused) audio.pause(); else stopped();
}
export const toggle = () => (player.get().playing || player.get().waiting ? pause() : play());

export function seek(position: number) {
  if (!book) return;
  const to = Math.min(Math.max(0, position), Math.max(0, book.duration - 0.5)), { sleep, playing } = player.get();
  // The listener chose this spot, so playing again shouldn't move it.
  pausedAt = null;
  player.set({ position: to, sleep: sleep?.kind === "chapter" ? { kind: "chapter", end: chapterEnd(book, chapterAt(book.chapters, to)) } : sleep });
  place(to);
  if (!playing) saveProgress(book.id, to, { send: true });
  mediaPosition();
}
export const skip = (seconds: number) => seek(player.get().position + seconds);

/** Back goes to the start of this chapter first, and to the one before it on a second press. */
export function skipChapter(step: 1 | -1) {
  if (!book) return;
  const { position } = player.get(), i = chapterAt(book.chapters, position);
  if (step === 1) return seek(chapterEnd(book, i));
  seek(position - (book.chapters[i]?.start ?? 0) > 4 ? book.chapters[i].start : book.chapters[i - 1]?.start ?? 0);
}

export function setRate(rate: number) {
  const r = Math.min(3, Math.max(0.5, Math.round(rate * 20) / 20));
  if (audio) audio.playbackRate = audio.defaultPlaybackRate = r;
  player.set({ rate: r });
  saved.set("rate", r);
  if (book) saved.set("rates", { ...saved.get<Record<string, number>>("rates", {}), [book.id]: r });
  mediaPosition();
}

export function setSleep(to: number | "chapter" | null) {
  if (audio) audio.volume = 1;
  tickAt = Date.now();
  player.set({ sleep: to === null || !book ? null : to === "chapter" ? { kind: "chapter", end: chapterEnd(book, chapterAt(book.chapters, player.get().position)) } : { kind: "time", left: to * 60 } });
  if (to !== null) saved.set("sleep", to);
  mediaPosition();
}

/** Takes the book off the player, such as when it is deleted. */
export function eject() {
  turn++;
  wanted = false;
  book = null;
  index = -1;
  if (audio) { audio.pause(); audio.removeAttribute("src"); audio.load(); }
  player.set({ bookId: null, position: 0, playing: false, waiting: false, sleep: null, error: "", stream: false });
}

/** Brings back the last book, paused, so one tap carries on. */
export function restore() {
  const b = findBook(saved.get<string | null>("last", null));
  if (b && !book) load(b);
}

/* Lock screen, headphones and the car */
function media() {
  const m = navigator.mediaSession;
  if (!m) return;
  const on = (action: MediaSessionAction, fn: MediaSessionActionHandler) => { try { m.setActionHandler(action, fn); } catch {} };
  on("play", play);
  on("pause", pause);
  on("seekbackward", (d) => skip(-(d.seekOffset ?? 30)));
  on("seekforward", (d) => skip(d.seekOffset ?? 30));
  on("seekto", (d) => { if (book && d.seekTime !== undefined) seek(stretch(book, player.get().position).start + d.seekTime); });
}
let shown = "";
/** Says what is playing and how far along it is, by chapter, like the player itself. */
function mediaPosition() {
  const m = navigator.mediaSession;
  if (!m || !book) return;
  const { position, rate, sleep } = player.get(), { i, start, end, title } = stretch(book, position), left = sleepLeft(player.get());
  // Web apps can't put a timer of their own on the lock screen, so it goes in the line under the title, to the minute.
  const timer = sleep?.kind === "chapter" ? "Stops at the end of the chapter" : left !== null ? `Stops in ${Math.max(1, Math.ceil(left / 60))} min` : "";
  // Only when something changed: every new card makes the phone fetch the cover again.
  const card = JSON.stringify([book.id, i, title, book.title, book.author, book.cover, timer]);
  if (card !== shown) {
    shown = card;
    const many = book.chapters.length > 1;
    m.metadata = new MediaMetadata({
      title, artist: [timer, many ? book.title : book.author].filter(Boolean).join(" · "), album: many ? book.author : "",
      artwork: book.cover ? [{ src: `/api/books/${book.id}/cover?v=${book.cover}`, type: "image/jpeg" }] : [],
    });
  }
  const duration = end - start;
  try { m.setPositionState({ duration, playbackRate: rate, position: Math.min(Math.max(0, position - start), duration) }); } catch {}
}

/** Another device may have listened further. Follows it, unless this one is playing. */
export function refresh() {
  const b = book && findBook(book.id);
  if (!b) { if (book) eject(); return; }
  book = b;
  const p = progressOf(b), { playing, position } = player.get();
  if (playing || wanted || !p || p.finished || Math.abs(p.position - position) < 2) return;
  pausedAt = p.at;
  player.set({ position: p.position });
  mediaPosition();
  place(p.position);
}
