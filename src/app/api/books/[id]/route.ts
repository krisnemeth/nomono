import { eq } from "drizzle-orm";
import { books, db } from "@/db";
import { withBook } from "@/lib/auth-server";
import { deleteBook } from "@/lib/usage";

export const PATCH = withBook(async (req, id) => {
  const body = await req.json().catch(() => ({}));
  const set: Partial<Record<"title" | "author" | "narrator", string> & { series: string | null; part: number | null }> = {};
  for (const k of ["title", "author", "narrator"] as const)
    if (typeof body[k] === "string") set[k] = body[k].trim().slice(0, 300);
  // null asks for a new look-up.
  if (body.series === null || typeof body.series === "string") set.series = body.series?.trim().slice(0, 300) ?? null;
  if (body.part === null || (Number.isFinite(body.part) && body.part >= 0 && body.part <= 10_000)) set.part = body.part;
  if (set.title === "" || !Object.keys(set).length) return Response.json({ error: "Give the book a title." }, { status: 400 });
  await db.update(books).set(set).where(eq(books.id, id));
  return new Response(null, { status: 204 });
});

export const DELETE = withBook(async (_req, id) => {
  await deleteBook(id);
  return new Response(null, { status: 204 });
});
