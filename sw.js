/* CafeSathi service worker.
   - Pages (HTML): network first, so every new version you push to GitHub reaches all cafes on their next open.
     The last good copy is kept only as an offline fallback.
   - Only files from this same site are handled. Supabase, Razorpay, fonts and CDN calls are never touched or cached.
   - Change VER only if you want to force-clear the old offline copy. A new index.html needs no change here. */
const VER = "cs-pwa-v1";
const STATIC = ["manifest.json", "icon-192.png", "icon-512.png"];
const PAGE_KEY = () => new Request(self.registration.scope);

self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(VER).then((c) => Promise.all(STATIC.map((u) => c.add(u).catch(() => {})))).catch(() => {}));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VER).map((k) => caches.delete(k)))).catch(() => {}).then(() => self.clients.claim())
  );
});

self.addEventListener("message", (e) => { if (e.data === "SKIP_WAITING") self.skipWaiting(); });

function netFirstPage(req) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 8000);
  return fetch(req, { cache: "no-cache", signal: ctl.signal }).then((res) => {
    clearTimeout(t);
    if (res && res.ok) { const copy = res.clone(); caches.open(VER).then((c) => c.put(PAGE_KEY(), copy)).catch(() => {}); }
    return res;
  }).catch(() => {
    clearTimeout(t);
    return caches.open(VER).then((c) => c.match(PAGE_KEY())).then((hit) => hit || new Response("<!doctype html><meta name=viewport content='width=device-width,initial-scale=1'><body style='font:16px system-ui;padding:32px;text-align:center'><h2>No internet</h2><p>Connect to the internet and open CafeSathi again.</p>", { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } }));
  });
}

function staleStatic(req) {
  return caches.open(VER).then((c) => c.match(req).then((hit) => {
    const net = fetch(req).then((res) => { if (res && res.ok) c.put(req, res.clone()).catch(() => {}); return res; }).catch(() => hit);
    return hit || net;
  }));
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.mode === "navigate") { e.respondWith(netFirstPage(req)); return; }
  if (/\/(manifest\.json|icon-\d+\.png)$/.test(url.pathname)) { e.respondWith(staleStatic(req)); return; }
});
