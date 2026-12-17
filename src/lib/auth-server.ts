import "server-only";
import { createNeonAuth } from "@neon/auth/next/server";
import { and, eq } from "drizzle-orm";
import { books, db } from "@/db";

export const auth = createNeonAuth({
  baseUrl: process.env.NEON_AUTH_BASE_URL!,
  cookies: { secret: process.env.NEON_AUTH_COOKIE_SECRET! },
});

const allowed = (process.env.ALLOWED_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
const fail = (error: string, status: number) => Response.json({ error }, { status });

type User = { id: string; name: string; email: string };
type Handler<C> = (req: Request, ctx: C, user: User) => Promise<Response>;

/** For route handlers: 401 without a session, 403 for someone who isn't on the list. */
export const withUser = <C>(handler: Handler<C>) => async (req: Request, ctx: C) => {
  const { data } = await auth.getSession();
  const user = data?.user;
  if (!user) return fail("Sign in to continue.", 401);
  if (allowed.length && !allowed.includes(user.email.toLowerCase())) return fail("This library is private.", 403);
  return handler(req, ctx, { id: user.id, name: user.name, email: user.email });
};

export type BookCtx = { params: Promise<{ id: string }> };
const UUID = /^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

/** For /api/books/[id]/…: 404 unless the book is the caller's own. */
export const withBook = (handler: (req: Request, bookId: string, user: User) => Promise<Response>) =>
  withUser<BookCtx>(async (req, ctx, user) => {
    const { id } = await ctx.params;
    if (!isUuid(id)) return fail("No such book.", 404);
    const [own] = await db.select({ id: books.id }).from(books).where(and(eq(books.id, id), eq(books.userId, user.id)));
    return own ? handler(req, id, user) : fail("No such book.", 404);
  });
