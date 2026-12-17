import { bookmarks, db } from "@/db";
import { isUuid, withBook } from "@/lib/auth-server";

export const POST = withBook(async (req, bookId, user) => {
  const { id, position, note } = await req.json().catch(() => ({}));
  if (!isUuid(id) || !Number.isFinite(position) || position < 0) return Response.json({ error: "Bad request." }, { status: 400 });
  await db.insert(bookmarks).values({ id, bookId, userId: user.id, position, note: String(note ?? "").slice(0, 1000) }).onConflictDoNothing();
  return new Response(null, { status: 204 });
});
