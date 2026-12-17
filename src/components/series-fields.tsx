"use client";
import { useId } from "react";
import { library } from "@/lib/library";

/** Which series a book is in and which one it is. Offers the series that are already in the library, so the names match. */
export function SeriesFields({ series, part, id = "", hint }: { series: string | null; part: number | null; id?: string; hint?: string }) {
  const list = useId(), books = library.use((s) => s.data?.books), known = [...new Set((books ?? []).map((b) => b.series?.trim()).filter(Boolean))].sort();
  return (
    <div>
      <div className="flex gap-3">
        <label className="block min-w-0 flex-1">Series<input name={`series${id}`} list={list} maxLength={300} defaultValue={series ?? ""} autoComplete="off" className="field mt-1" /></label>
        <label className="block w-24 shrink-0">Number<input name={`part${id}`} inputMode="decimal" pattern="\d{1,4}([.,]\d+)?" title="A number, such as 4" defaultValue={part ?? ""} autoComplete="off" className="field mt-1" /></label>
      </div>
      <datalist id={list}>{known.map((k) => <option key={k} value={k} />)}</datalist>
      {hint && <p className="mt-1.5 text-[15px] text-soft">{hint}</p>}
    </div>
  );
}
export function readSeries(d: FormData, id = "") {
  const part = parseFloat(String(d.get(`part${id}`) ?? "").replace(",", "."));
  return { series: String(d.get(`series${id}`) ?? "").trim(), part: Number.isNaN(part) ? null : part };
}
