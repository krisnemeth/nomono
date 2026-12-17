import { withBook } from "@/lib/auth-server";
import { dropCloud } from "@/lib/usage";

/** Deletes the stored audio. The book stays, for the device that holds its files. */
export const DELETE = withBook(async (_req, id) => {
  await dropCloud(id);
  return new Response(null, { status: 204 });
});
