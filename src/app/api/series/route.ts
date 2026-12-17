import { and, eq, isNull } from "drizzle-orm";
import { books, db } from "@/db";
import { withUser } from "@/lib/auth-server";
import { findPlace } from "@/lib/series-lookup";
import { pooled } from "@/lib/storage";

/** Looks up the books nobody has looked up yet, a few at a time. Answers with the ones that are settled now. */
export const POST = withUser(async (_req, _ctx, user) => {
  const open = await db.select({ id: books.id, title: books.title, author: books.author, part: books.part }).from(books)
    .where(and(eq(books.userId, user.id), eq(books.ready, true), isNull(books.series))).limit(20);
  const found = await pooled(open, async (b) => {
    try {
      const place = await findPlace(b.title, b.author), set = { series: place?.series ?? "", part: b.part ?? place?.part ?? null };
      // Someone may have filled it in by hand in the meantime.
      await db.update(books).set(set).where(and(eq(books.id, b.id), isNull(books.series)));
      return { id: b.id, ...set };
    } catch { return null; /* it stays open, for the next time */ }
  });
  return Response.json({ found: found.filter((f) => f !== null), more: open.length === 20 });
});
