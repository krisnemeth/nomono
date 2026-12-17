import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import { books, db } from "@/db";
import { withBook } from "@/lib/auth-server";

/** Covers are JPEGs, made small by the browser before they are sent. */
export const GET = withBook(async (_req, id) => {
  const [row] = await db.select({ cover: books.cover }).from(books).where(eq(books.id, id));
  if (!row?.cover) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(row.cover), { headers: {
    "content-type": "image/jpeg", "cache-control": "private, max-age=31536000, immutable", "x-content-type-options": "nosniff",
  } });
});

export const PUT = withBook(async (req, id) => {
  const cover = Buffer.from(await req.arrayBuffer());
  if (cover.length > 2_000_000 || cover.readUInt16BE(0) !== 0xffd8) return Response.json({ error: "That picture can't be used." }, { status: 400 });
  const coverTag = createHash("sha256").update(cover).digest("hex").slice(0, 12);
  await db.update(books).set({ cover, coverTag }).where(eq(books.id, id));
  return Response.json({ cover: coverTag });
});
