import { and, eq, isNotNull } from "drizzle-orm";
import { books, db, tracks } from "@/db";
import { withBook } from "@/lib/auth-server";
import { finishUpload, pooled } from "@/lib/storage";

export const maxDuration = 300;

/** Closes every upload, then shows the book. Safe to call again after a failure. */
export const POST = withBook(async (_req, id) => {
  const open = await db.select().from(tracks).where(and(eq(tracks.bookId, id), isNotNull(tracks.uploadId)));
  const done = await pooled(open, async (f) => {
    if (!(await finishUpload(f.key, f.uploadId!, f.size))) return false;
    await db.update(tracks).set({ uploadId: null }).where(eq(tracks.id, f.id));
    return true;
  });
  if (done.includes(false)) return Response.json({ error: "Part of the book didn't arrive. Try the upload again." }, { status: 409 });
  await db.update(books).set({ ready: true }).where(eq(books.id, id));
  return new Response(null, { status: 204 });
});
