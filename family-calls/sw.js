const CACHE = "family-calls-eb956e3636";
const RING_FOR = 40000, RING_EVERY = 3500;
const FILES = ["./", "app.js", "app.css", "manifest.webmanifest", "icon-192.png"];
self.addEventListener("install", (e) => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES))); });
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith("family-calls-") && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
// Network first, so a new version shows up at once; the cache only covers being offline.
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).catch(async () => (await caches.match(e.request, { ignoreSearch: true })) || Response.error()));
});
self.addEventListener("push", (e) => {
  let d = {}; try { d = e.data.json(); } catch {}
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const looking = wins.some((w) => w.visibilityState === "visible");
    const from = d.from || "Family";
    if (d.type === "cancel") {
      return self.registration.showNotification(`Missed call from ${from}`, { tag: d.callId, icon: "icon-192.png", silent: true, data: {} });
    }
    const alert = () => self.registration.showNotification(`${from} is calling`, {
      tag: d.callId, renotify: !looking, icon: "icon-192.png", body: "Video call", requireInteraction: !looking, silent: looking,
      vibrate: [600, 300, 600, 300, 600], data: d,
      actions: [{ action: "answer", title: "Answer" }, { action: "decline", title: "Not now" }],
    });
    await alert();
    if (looking) return;
    // A page can't play a ringtone while it is closed, so repeat the alert sound until somebody reacts.
    for (const end = Date.now() + RING_FOR; Date.now() < end;) {
      await new Promise((r) => setTimeout(r, RING_EVERY));
      const [n] = await self.registration.getNotifications({ tag: d.callId });
      if (!n || !n.data?.callId) return; // answered, dismissed or turned into "missed call"
      await alert();
    }
    for (const n of await self.registration.getNotifications({ tag: d.callId })) if (n.data?.callId) n.close();
  })());
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const d = e.notification.data || {};
  if (e.action === "decline") return;
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const msg = d.callId ? { launch: { callId: d.callId, from: d.from, answer: e.action === "answer" } } : null;
    if (wins[0]) { await wins[0].focus().catch(() => {}); if (msg) wins[0].postMessage(msg); return; }
    const q = d.callId ? `?call=${encodeURIComponent(d.callId)}&from=${encodeURIComponent(d.from || "")}${e.action === "answer" ? "&answer=1" : ""}` : "";
    await self.clients.openWindow("./" + q);
  })());
});
