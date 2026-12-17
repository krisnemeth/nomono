/// <reference lib="webworker" />
/** Writes a book's files into the browser's private storage. A worker, because Safari only allows that here. */
export type Job = { bookId: string; files: { name: string; size: number; url?: string; /** a file the listener picked, instead of a link */ blob?: Blob }[] };
export type Report = { have: number } | { done: true } | { error: "full" | "network" | "unknown" };

type Handle = { getSize(): number; truncate(n: number): void; write(b: Uint8Array, o: { at: number }): number; flush(): void; close(): void };
const tell = (r: Report) => postMessage(r);

onmessage = async ({ data: { bookId, files } }: MessageEvent<Job>) => {
  try {
    const root = await navigator.storage.getDirectory();
    const dir = await (await root.getDirectoryHandle("books", { create: true })).getDirectoryHandle(bookId, { create: true });
    let before = 0, told = 0;
    for (const f of files) {
      const entry = await dir.getFileHandle(f.name, { create: true });
      const file = (await (entry as unknown as { createSyncAccessHandle(): Promise<Handle> }).createSyncAccessHandle());
      try {
        let have = file.getSize();
        if (have > f.size || f.blob) { file.truncate(0); have = 0; }
        while (f.blob && have < f.size) {
          const piece = new Uint8Array(await f.blob.slice(have, have + 8 * 1024 * 1024).arrayBuffer());
          if (!piece.length) throw new Error("The file ended early.");
          if (file.write(piece, { at: have }) < piece.length) throw new DOMException("", "QuotaExceededError");
          have += piece.length;
          tell({ have: before + have });
        }
        for (let tries = 0; have < f.size;) {
          try {
            // Carries on from where the last attempt stopped.
            const res = await fetch(f.url!, { headers: have ? { range: `bytes=${have}-` } : {} });
            if (!res.ok || !res.body) throw new Error(String(res.status));
            if (have && res.status !== 206) { file.truncate(0); have = 0; }
            const reader = res.body.getReader();
            for (let r = await reader.read(); !r.done; r = await reader.read()) {
              if (file.write(r.value, { at: have }) < r.value.length) throw new DOMException("", "QuotaExceededError");
              have += r.value.length;
              tries = 0;
              if (Date.now() - told > 250) { told = Date.now(); tell({ have: before + have }); }
            }
          } catch (e) {
            if ((e as Error).name === "QuotaExceededError") return tell({ error: "full" });
            if (++tries > 4) return tell({ error: "network" });
            await new Promise((r) => setTimeout(r, 1000 * 2 ** tries));
          }
        }
        file.flush();
      } finally { file.close(); }
      before += f.size;
      tell({ have: before });
    }
    tell({ done: true });
  } catch (e) {
    tell({ error: (e as Error).name === "QuotaExceededError" ? "full" : "unknown" });
  }
};
