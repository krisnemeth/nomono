import { asc, eq } from "drizzle-orm";
import { db, tracks } from "@/db";
import { withBook } from "@/lib/auth-server";
import { signRead } from "@/lib/storage";

/** Links to the audio itself, good for a day. */
export const GET = withBook(async (_req, id) => {
  const files = await db.select({ id: tracks.id, key: tracks.key }).from(tracks).where(eq(tracks.bookId, id)).orderBy(asc(tracks.idx));
  const urls = Object.fromEntries(await Promise.all(files.map(async (f) => [f.id, await signRead(f.key)] as const)));
  return Response.json({ urls }, { headers: { "cache-control": "no-store" } });
});
