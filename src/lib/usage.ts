import "server-only";
import { and, eq, lt, sum } from "drizzle-orm";
import { books, db, tracks } from "@/db";
import { pooled, removeFile } from "@/lib/storage";

/** Everything in the bucket, unfinished uploads included: the storage plan is shared by everyone who signs in. */
export async function storageUsed() {
  const [row] = await db.select({ n: sum(tracks.size) }).from(tracks).innerJoin(books, eq(books.id, tracks.bookId)).where(eq(books.cloud, true));
  return Number(row?.n ?? 0);
}

/** The files first: a row without files can be cleaned up later, files without a row can't. */
export async function deleteBook(id: string) {
  await removeAudio(id);
  await db.delete(books).where(eq(books.id, id));
}

async function removeAudio(id: string) {
  const files = await db.select({ key: tracks.key, uploadId: tracks.uploadId }).from(tracks).innerJoin(books, eq(books.id, tracks.bookId))
    .where(and(eq(tracks.bookId, id), eq(books.cloud, true)));
  await pooled(files, (f) => removeFile(f.key, f.uploadId));
}

/** Frees the room a book takes here. From then on its audio is only on the listener's device. */
export async function dropCloud(id: string) {
  await removeAudio(id);
  await db.update(books).set({ cloud: false }).where(and(eq(books.id, id), eq(books.ready, true)));
}

/** Uploads that were abandoned, such as by closing the tab. */
export async function sweep(userId: string) {
  const old = await db.select({ id: books.id }).from(books)
    .where(and(eq(books.userId, userId), eq(books.ready, false), lt(books.createdAt, new Date(Date.now() - 24 * 3600_000))));
  for (const b of old) await deleteBook(b.id);
}
