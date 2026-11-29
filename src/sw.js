// عامل الخدمة: الواجهة من الشبكة أولًا، والخطوط والبيانات من التخزين أولًا. نموذج «تلاوة» يحفظه المحرّك بنفسه.
const V = "__V__";
const SHELL = "shell-" + V, STATIC = "static-v1";
self.addEventListener("install", (e) => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("shell-") && k !== SHELL).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  const staticLike = /\/(fonts|data|ort)\//.test(u.pathname) || u.host.includes("gstatic") || u.host.includes("fonts.googleapis");
  const same = u.origin === location.origin;
  if (staticLike) {
    e.respondWith(caches.open(STATIC).then(async (c) => (await c.match(e.request)) || fetch(e.request).then((r) => { if (r.ok) c.put(e.request, r.clone()); return r; })));
  } else if (same) {
    e.respondWith(fetch(e.request).then((r) => { if (r.ok) caches.open(SHELL).then((c) => c.put(e.request, r.clone())); return r; })
      .catch(() => caches.match(e.request, { ignoreSearch: true })));
  }
});
