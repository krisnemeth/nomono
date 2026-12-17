"use client";
import { CheckCircleIcon, DownloadSimpleIcon, PauseIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { download, downloads, offload, pauseDownload } from "@/lib/downloads";
import { gb } from "@/lib/time";
import type { Book } from "@/lib/types";

/** Download, pause, resume, or offload: whichever makes sense for this book on this device. */
export function DeviceButton({ book, className = "" }: { book: Book; className?: string }) {
  const local = downloads.use((s) => s.books[book.id]), able = downloads.use((s) => s.able);
  const [sure, setSure] = useState(false);
  if (!able) return <p className="text-[15px] text-soft">This browser can&apos;t keep books offline.</p>;
  const btn = `btn btn-calm shape shape-sm ${className}`, done = Math.floor(((local?.have ?? 0) / book.size) * 100);
  if (local?.state === "loading") return <button className={btn} onClick={() => pauseDownload(book.id)}><PauseIcon size={20} weight="fill" aria-hidden />Pause download, {done}%</button>;
  if (local?.state === "done") return sure
    ? <button className={btn} onClick={() => { setSure(false); void offload(book.id); }}>Remove {gb(book.size)} from this device</button>
    : <button className={btn} onClick={() => setSure(true)}><CheckCircleIcon size={20} weight="fill" aria-hidden />On this device. Offload?</button>;
  return <button className={btn} onClick={() => void download(book)}><DownloadSimpleIcon size={20} weight="bold" aria-hidden />{local ? `Resume download, ${done}%` : `Download, ${gb(book.size)}`}</button>;
}
