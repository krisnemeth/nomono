import { lt, sql } from "drizzle-orm";
import { db, progress } from "@/db";
import { withBook } from "@/lib/auth-server";

/** Keeps whichever position is newest, so a phone that was offline can't undo what another device did since. */
export const PUT = withBook(async (req, bookId) => {
  const { position, finished, at } = await req.json().catch(() => ({}));
  if (!Number.isFinite(position) || position < 0 || !Number.isFinite(at)) return Response.json({ error: "Bad request." }, { status: 400 });
  const row = { position, finished: finished === true, listenedAt: new Date(Math.min(at, Date.now())) };
  await db.insert(progress).values({ bookId, ...row })
    .onConflictDoUpdate({ target: progress.bookId, set: row, setWhere: lt(progress.listenedAt, sql`excluded.listened_at`) });
  return new Response(null, { status: 204 });
});
