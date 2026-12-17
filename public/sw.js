// Keeps the app itself working offline. The audio isn't here: it's in the browser's private file storage.
const SHELL = "nomono-shell", COVERS = "nomono-covers", HOME = "/library";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

const firstSaved = async (name, req) => {
  const hit = await caches.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) (await caches.open(name)).put(req, res.clone());
  return res;
};
const page = async (req) => {
  const copy = await caches.match(HOME);
  if (!copy || new URL(req.url).pathname !== HOME) return fetch(req);
  // A connection that is there but dead shouldn't keep a listener waiting.
  const late = new Promise((done) => setTimeout(done, 4000, copy.clone()));
  return Promise.race([fetch(req).catch(() => copy), late]);
};

self.addEventListener("fetch", (e) => {
  const { request } = e, url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin) return;
  if (request.mode === "navigate") return e.respondWith(page(request));
  if (/^\/(_next\/static|surfaces)\//.test(url.pathname)) return e.respondWith(firstSaved(SHELL, request));
  if (/^\/api\/books\/[^/]+\/cover$/.test(url.pathname)) return e.respondWith(firstSaved(COVERS, request));
});
