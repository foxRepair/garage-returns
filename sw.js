// Garage Returns Scanner service worker: offline app shell + receive shared files.
const VERSION = 'returns-v1';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './icon-maskable-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION && k !== 'share-inbox').map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method === 'POST' && url.pathname.endsWith('/share-target')) { e.respondWith(receiveShare(e.request)); return; }
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // serve from cache instantly, refresh the cache in the background
  e.respondWith(caches.open(VERSION).then(async c => {
    const key = e.request.mode === 'navigate' ? './index.html' : e.request;
    const hit = await c.match(key, {ignoreSearch: e.request.mode === 'navigate'});
    const net = fetch(e.request).then(r => { if (r.ok) c.put(key, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  }));
});
async function receiveShare(req) {
  try {
    const form = await req.formData(); const box = await caches.open('share-inbox'); let n = 0;
    for (const f of form.getAll('files')) { if (!f || !f.name) continue;
      await box.put('./inbox/' + Date.now() + '-' + (n++) + '/' + encodeURIComponent(f.name), new Response(f, {headers: {'content-type': f.type || 'application/octet-stream', 'x-name': encodeURIComponent(f.name)}})); }
  } catch (e) {}
  return Response.redirect('./?shared=1', 303);
}
