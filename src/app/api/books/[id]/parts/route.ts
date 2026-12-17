import { and, eq } from "drizzle-orm";
import { db, tracks } from "@/db";
import { isUuid, withBook } from "@/lib/auth-server";
import { signPart } from "@/lib/storage";

/** Signed links for some parts of one file. */
export const POST = withBook(async (req, id) => {
  const { track, parts } = await req.json().catch(() => ({}));
  if (!isUuid(track) || !Array.isArray(parts) || !parts.length || parts.length > 100 || !parts.every((n) => Number.isInteger(n) && n > 0 && n <= 10_000))
    return Response.json({ error: "Bad request." }, { status: 400 });
  const [file] = await db.select().from(tracks).where(and(eq(tracks.id, track), eq(tracks.bookId, id)));
  if (!file?.uploadId) return Response.json({ error: "That upload is closed." }, { status: 409 });
  return Response.json({ urls: await Promise.all(parts.map((n: number) => signPart(file.key, file.uploadId!, n))) });
});
