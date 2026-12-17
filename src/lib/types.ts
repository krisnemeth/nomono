export type Chapter = { title: string; /** seconds from the start of the book */ start: number };
export type Track = { id: string; name: string; mime: string; size: number; duration: number };
/** `at` is when the listener was last there, in ms: the newest one wins between devices. */
export type Progress = { position: number; finished: boolean; at: number };
export type Bookmark = { id: string; bookId: string; position: number; note: string; at: number };
export type Book = {
  id: string; title: string; author: string; narrator: string;
  /** null until it has been looked up, empty when the book stands on its own */
  series: string | null; part: number | null;
  duration: number; size: number; chapters: Chapter[]; tracks: Track[];
  /** changes with the picture, so a cover can be cached for good */
  cover: string | null;
  /** false: the audio is only on the device it was added on */
  cloud: boolean;
  addedAt: number; progress: Progress | null;
};
export type Library = { user: { id: string; name: string; email: string }; books: Book[]; bookmarks: Bookmark[];
  /** uploads under way, or left behind by a closed tab: they take up room too */
  unfinished: { id: string; title: string; size: number }[];
  used: number; limit: number };
export type NewBook = Pick<Book, "title" | "author" | "narrator" | "chapters"> & Partial<Pick<Book, "series" | "part">> & { tracks: Omit<Track, "id">[];
  /** the ids the files already have on the device, when the audio stays there */
  device?: { id: string; tracks: string[] } };
