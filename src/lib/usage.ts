import "server-only";
import { and, eq, lt, sum } from "drizzle-orm";
import { books, db, tracks } from "@/db";
import { pooled, removeFile } from "@/lib/storage";

/** Everything in the bucket, unfinished uploads included: the storage plan is shared by everyone who signs in. */
export async function storageUsed() {
  const [row] = await db.select({ n: sum(tracks.size) }).from(tracks);
  return Number(row?.n ?? 0);
}

/** The files first: a row without files can be cleaned up later, files without a row can't. */
export async function deleteBook(id: string) {
  const files = await db.select().from(tracks).where(eq(tracks.bookId, id));
  await pooled(files, (f) => removeFile(f.key, f.uploadId));
  await db.delete(books).where(eq(books.id, id));
}

/** Uploads that were abandoned, such as by closing the tab. */
export async function sweep(userId: string) {
  const old = await db.select({ id: books.id }).from(books)
    .where(and(eq(books.userId, userId), eq(books.ready, false), lt(books.createdAt, new Date(Date.now() - 24 * 3600_000))));
  for (const b of old) await deleteBook(b.id);
}
