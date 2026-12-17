"use client";
import { offload } from "./downloads";
import { deleteBook } from "./library";
import { eject, player } from "./player";

/** Gone everywhere: the files and the rows on the server, and the copy on this device. */
export async function removeForGood(book: { id: string; title: string; size: number }) {
  await deleteBook(book);
  if (player.get().bookId === book.id) eject();
  void offload(book.id);
}
