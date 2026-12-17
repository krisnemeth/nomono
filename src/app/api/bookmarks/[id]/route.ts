import { and, eq } from "drizzle-orm";
import { bookmarks, db } from "@/db";
import { isUuid, withUser, type BookCtx } from "@/lib/auth-server";

export const DELETE = withUser<BookCtx>(async (_req, ctx, user) => {
  const { id } = await ctx.params;
  if (isUuid(id)) await db.delete(bookmarks).where(and(eq(bookmarks.id, id), eq(bookmarks.userId, user.id)));
  return new Response(null, { status: 204 });
});
