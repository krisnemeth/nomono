import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { books, db, tracks } from "@/db";
import { isUuid, withUser } from "@/lib/auth-server";
import { pooled, startUpload, STORAGE_LIMIT } from "@/lib/storage";
import type { NewBook } from "@/lib/types";
import { storageUsed, sweep } from "@/lib/usage";

const num = (v: unknown, max: number) => typeof v === "number" && Number.isFinite(v) && v > 0 && v <= max;
const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const MAX_FILE = 10 * 1024 ** 3;

/** Opens a book: one upload per file, to be filled through /parts and closed through /complete. */
export const POST = withUser(async (req, _ctx, user) => {
  const body = (await req.json().catch(() => null)) as NewBook | null;
  const files = Array.isArray(body?.tracks) ? body.tracks : [];
  if (!body || !str(body.title, 300) || !files.length || files.length > 2000 || !files.every((f) =>
    num(f.size, MAX_FILE) && num(f.duration, 1e6) && /^audio\/[\w.+-]+$/.test(f.mime)))
    return Response.json({ error: "That doesn't look like an audiobook." }, { status: 400 });

  const duration = files.reduce((n, f) => n + f.duration, 0);
  const chapters = (Array.isArray(body.chapters) ? body.chapters : []).slice(0, 5000)
    .filter((c) => Number.isFinite(c?.start) && c.start >= 0 && c.start < duration)
    .map((c) => ({ title: str(c.title, 300), start: c.start })).sort((a, b) => a.start - b.start);
  const about = { userId: user.id, title: str(body.title, 300), author: str(body.author, 300), narrator: str(body.narrator, 300), duration, chapters,
    series: str(body.series, 300) || null, part: body.part === 0 || num(body.part, 10_000) ? body.part : null };

  // The audio is already on the device and stays there. Only what describes it is kept.
  if (body.device) {
    const { id, tracks: ids } = body.device;
    if (!isUuid(id) || !Array.isArray(ids) || ids.length !== files.length || !ids.every(isUuid)) return Response.json({ error: "Bad request." }, { status: 400 });
    const [old] = await db.select({ userId: books.userId }).from(books).where(eq(books.id, id));
    if (old && old.userId !== user.id) return Response.json({ error: "Bad request." }, { status: 409 });
    if (!old) await db.batch([
      db.insert(books).values({ id, ...about, cloud: false, ready: true }),
      db.insert(tracks).values(files.map((f, idx) => ({ id: ids[idx], bookId: id, idx, key: "", name: str(f.name, 300), mime: f.mime, size: f.size, duration: f.duration }))),
    ]);
    return Response.json({ id, tracks: ids }, { status: 201 });
  }

  await sweep(user.id);
  const size = files.reduce((n, f) => n + f.size, 0);
  if ((await storageUsed()) + size > STORAGE_LIMIT)
    return Response.json({ error: "There isn't enough room left in your storage for this book. Delete one first." }, { status: 413 });

  const id = randomUUID();
  const rows = await pooled(files, async (f, idx) => {
    const key = `${user.id}/${id}/${String(idx).padStart(4, "0")}`;
    return { id: randomUUID(), bookId: id, idx, key, name: str(f.name, 300), mime: f.mime, size: f.size, duration: f.duration, uploadId: await startUpload(key, f.mime) };
  });
  await db.batch([
    db.insert(books).values({ id, ...about }),
    db.insert(tracks).values(rows),
  ]);
  return Response.json({ id, tracks: rows.map((r) => r.id) }, { status: 201 });
});
