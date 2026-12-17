import {
  boolean, customType, doublePrecision, bigint, index, integer, jsonb, pgTable, text, timestamp, uniqueIndex, uuid,
} from "drizzle-orm/pg-core";
import type { Chapter } from "@/lib/types";

/** neon-http hands bytea back as a `\x…` hex string, so normalise both ways. */
const bytea = customType<{ data: Buffer; driverData: string | Buffer }>({
  dataType: () => "bytea",
  toDriver: (value) => `\\x${value.toString("hex")}`,
  fromDriver: (value) => typeof value === "string" ? Buffer.from(value.replace(/^\\x/, ""), "hex") : Buffer.from(value),
});

const at = (name: string) => timestamp(name, { withTimezone: true }).notNull().defaultNow();

export const books = pgTable("books", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id").notNull(),
  title: text("title").notNull(),
  author: text("author").notNull().default(""),
  narrator: text("narrator").notNull().default(""),
  /** null until it has been looked up, empty when the book stands on its own */
  series: text("series"),
  part: doublePrecision("part"),
  duration: doublePrecision("duration").notNull(),
  chapters: jsonb("chapters").$type<Chapter[]>().notNull(),
  /** false until every file has landed, so half-finished uploads never show */
  ready: boolean("ready").notNull().default(false),
  /** false when the audio is only on the listener's own device; `tracks` then describes files this server never had */
  cloud: boolean("cloud").notNull().default(true),
  cover: bytea("cover"),
  coverTag: text("cover_tag"),
  createdAt: at("created_at"),
}, (t) => [index("books_user").on(t.userId, t.createdAt)]);

/** The audio files of a book, in order. The bytes are in object storage, under `key`. */
export const tracks = pgTable("tracks", {
  id: uuid("id").primaryKey().defaultRandom(),
  bookId: uuid("book_id").notNull().references(() => books.id, { onDelete: "cascade" }),
  idx: integer("idx").notNull(),
  key: text("key").notNull(),
  name: text("name").notNull(),
  mime: text("mime").notNull(),
  size: bigint("size", { mode: "number" }).notNull(),
  duration: doublePrecision("duration").notNull(),
  /** the multipart upload, until it is complete */
  uploadId: text("upload_id"),
}, (t) => [uniqueIndex("tracks_book_idx").on(t.bookId, t.idx)]);

export const progress = pgTable("progress", {
  bookId: uuid("book_id").primaryKey().references(() => books.id, { onDelete: "cascade" }),
  position: doublePrecision("position").notNull(),
  finished: boolean("finished").notNull().default(false),
  listenedAt: timestamp("listened_at", { withTimezone: true }).notNull(),
});

export const bookmarks = pgTable("bookmarks", {
  /** made on the device, so one can be added offline and sent later */
  id: uuid("id").primaryKey(),
  bookId: uuid("book_id").notNull().references(() => books.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull(),
  position: doublePrecision("position").notNull(),
  note: text("note").notNull().default(""),
  createdAt: at("created_at"),
}, (t) => [index("bookmarks_user").on(t.userId)]);
