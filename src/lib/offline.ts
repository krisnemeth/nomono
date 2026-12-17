"use client";
/** Saves the page and everything it loaded, so the app opens without a connection. Only in production: dev files change under the same name. */
export async function keepApp() {
  if (!("serviceWorker" in navigator)) return;
  if (process.env.NODE_ENV !== "production") {
    // A worker left by a production build on the same port would keep showing that build.
    for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister();
    return forgetApp();
  }
  if (!navigator.onLine) return;
  try {
    await navigator.serviceWorker.register("/sw.js");
    const shell = await caches.open("nomono-shell"), page = await fetch("/library", { cache: "no-store" });
    if (!page.ok || page.redirected) return;
    const html = await page.clone().text();
    const files = new Set([
      ...["metal.png", "board.webp", "coat.png"].map((f) => `${location.origin}/surfaces/${f}`),
      ...performance.getEntriesByType("resource").map((r) => r.name).filter((u) => u.startsWith(`${location.origin}/_next/static/`)),
      ...[...html.matchAll(/"(\/_next\/static\/[^"\\?]+[^"\\]*)"/g)].map((m) => location.origin + m[1]),
    ]);
    const have = new Set((await shell.keys()).map((r) => r.url));
    await Promise.all([...files].filter((u) => !have.has(u)).map((u) => shell.add(u).catch(() => {})));
    await shell.put("/library", page);
    for (const req of await shell.keys()) if (!files.has(req.url) && !req.url.endsWith("/library")) await shell.delete(req);
  } catch { /* the app still works online */ }
}
export async function forgetApp() {
  for (const name of await caches.keys().catch(() => [])) if (name.startsWith("nomono-")) await caches.delete(name);
}
