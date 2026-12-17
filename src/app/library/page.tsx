import type { Metadata } from "next";
import { LibraryView } from "@/components/library-view";

export const metadata: Metadata = { title: "Library" };

/** The same page for everyone: it holds no one's books, so it can be kept for offline use. The books come from /api/library. */
export default function Page() {
  return <LibraryView />;
}
