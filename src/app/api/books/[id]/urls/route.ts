import { and, asc, eq } from "drizzle-orm";
import { books, db, tracks } from "@/db";
import { withBook } from "@/lib/auth-server";
import { signRead } from "@/lib/storage";

/** Links to the audio itself, good for a day. */
export const GET = withBook(async (_req, id) => {
  const files = await db.select({ id: tracks.id, key: tracks.key }).from(tracks).innerJoin(books, eq(books.id, tracks.bookId)).where(and(eq(tracks.bookId, id), eq(books.cloud, true))).orderBy(asc(tracks.idx));
  if (!files.length) return Response.json({ error: "This book's audio isn't in the cloud." }, { status: 404 });
  const urls = Object.fromEntries(await Promise.all(files.map(async (f) => [f.id, await signRead(f.key)] as const)));
  return Response.json({ urls }, { headers: { "cache-control": "no-store" } });
});
