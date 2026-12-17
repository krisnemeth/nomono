import { and, asc, desc, eq, getTableColumns, sum } from "drizzle-orm";
import { bookmarks, books, db, progress, tracks } from "@/db";
import { withUser } from "@/lib/auth-server";
import { STORAGE_LIMIT } from "@/lib/storage";
import { storageUsed } from "@/lib/usage";
import type { Library } from "@/lib/types";

export const GET = withUser(async (_req, _ctx, user) => {
  const mine = and(eq(books.userId, user.id), eq(books.ready, true));
  const { cover: _cover, ...cols } = getTableColumns(books);
  const [rows, files, marks, used, open] = await Promise.all([
    db.select({ book: cols, progress }).from(books).leftJoin(progress, eq(progress.bookId, books.id)).where(mine).orderBy(desc(books.createdAt)),
    db.select(getTableColumns(tracks)).from(tracks).innerJoin(books, eq(books.id, tracks.bookId)).where(mine).orderBy(asc(tracks.idx)),
    db.select().from(bookmarks).where(eq(bookmarks.userId, user.id)).orderBy(asc(bookmarks.position)),
    storageUsed(),
    db.select({ id: books.id, title: books.title, size: sum(tracks.size) }).from(books).innerJoin(tracks, eq(tracks.bookId, books.id))
      .where(and(eq(books.userId, user.id), eq(books.ready, false))).groupBy(books.id),
  ]);
  return Response.json({
    user, used, limit: STORAGE_LIMIT,
    unfinished: open.map((b) => ({ id: b.id, title: b.title, size: Number(b.size) })),
    books: rows.map(({ book: b, progress: p }) => {
      const own = files.filter((f) => f.bookId === b.id);
      return {
        id: b.id, title: b.title, author: b.author, narrator: b.narrator, series: b.series, part: b.part, duration: b.duration, chapters: b.chapters,
        cover: b.coverTag, cloud: b.cloud, addedAt: b.createdAt.getTime(), size: own.reduce((n, f) => n + f.size, 0),
        tracks: own.map(({ id, name, mime, size, duration }) => ({ id, name, mime, size, duration })),
        progress: p && { position: p.position, finished: p.finished, at: p.listenedAt.getTime() },
      };
    }),
    bookmarks: marks.map((m) => ({ id: m.id, bookId: m.bookId, position: m.position, note: m.note, at: m.createdAt.getTime() })),
  } satisfies Library);
});
