/* Thunder Type service worker: sab kuch phone mein save, offline bhi chale */
const CACHE = "thunder-type-v4";
const CORE = [
  "./", "./index.html", "./manifest.json", "./logo.png",
  "./icon-192.png", "./icon-512.png",
  "./maskable-192.png", "./maskable-512.png", "./apple-touch-icon.png"
];
const BIG = ["./butterfly.mp4"]; /* video: na mile to bhi install na ruke */

self.addEventListener("install", e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await Promise.all(CORE.map(u => c.add(u).catch(() => {})));
    await Promise.all(BIG.map(u => c.add(u).catch(() => {})));
    self.skipWaiting();
  })());
});

self.addEventListener("activate", e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

/* video ko Range request chahiye hoti hai, isliye cache se tukda kaat kar dete hain */
async function rangeFromCache(req, cached) {
  const buf = await cached.arrayBuffer();
  const m = /bytes=(\d+)-(\d*)/.exec(req.headers.get("range"));
  const start = +m[1];
  const end = m[2] ? Math.min(+m[2], buf.byteLength - 1) : buf.byteLength - 1;
  return new Response(buf.slice(start, end + 1), {
    status: 206,
    statusText: "Partial Content",
    headers: {
      "Content-Type": cached.headers.get("Content-Type") || "video/mp4",
      "Content-Range": `bytes ${start}-${end}/${buf.byteLength}`,
      "Content-Length": String(end - start + 1)
    }
  });
}

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; /* bahar ki cheezein browser sambhale */

  /* page ka HTML: pehle internet se (taaki update turant dikhe), na ho to saved copy */
  if (req.mode === "navigate") {
    e.respondWith((async () => {
      try {
        const res = await fetch(req);
        if (res.ok) { const c = await caches.open(CACHE); c.put("./index.html", res.clone()); }
        return res;
      } catch (err) {
        return (await caches.match("./index.html")) || (await caches.match("./")) || Response.error();
      }
    })());
    return;
  }

  e.respondWith((async () => {
    const cached = await caches.match(req, { ignoreSearch: true });
    if (cached) {
      if (req.headers.get("range")) return rangeFromCache(req, cached);
      return cached;
    }
    try {
      const res = await fetch(req);
      if (res.ok && res.status === 200) {
        const c = await caches.open(CACHE);
        c.put(req, res.clone());
      }
      return res;
    } catch (err) {
      if (req.mode === "navigate") {
        const home = await caches.match("./index.html");
        if (home) return home;
      }
      throw err;
    }
  })());
});
