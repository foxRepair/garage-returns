// Garage Returns Scanner service worker: offline app shell + receive shared files.
// Bump VERSION on every release so installed copies pick up the new app.
const VERSION = 'returns-v3-3';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './icon-maskable-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL.map(u => new Request(u, {cache: 'reload'})))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION && k !== 'share-inbox').map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method === 'POST' && url.pathname.endsWith('/share-target')) { e.respondWith(receiveShare(e.request)); return; }
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (e.request.mode === 'navigate') {
    // the app page: try the network briefly (so updates arrive), fall back to the cached copy in a dead-signal garage
    e.respondWith((async () => { const c = await caches.open(VERSION);
      caches.keys().then(ks => ks.filter(k => k !== VERSION && k !== 'share-inbox').forEach(k => caches.delete(k)));
      try { const r = await Promise.race([fetch(e.request, {cache: 'no-cache'}), new Promise((_, rej) => setTimeout(() => rej(new Error('slow')), 3000))]);
        if (r.ok) c.put('./index.html', r.clone()); return r; }
      catch (err) { return (await c.match('./index.html')) || (await c.match('./')) || Response.error(); } })());
    return;
  }
  e.respondWith(caches.open(VERSION).then(async c => { const hit = await c.match(e.request);
    const net = fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; }).catch(() => hit);
    return hit || net; }));
});
async function receiveShare(req) {
  try {
    const form = await req.formData(); const box = await caches.open('share-inbox'); let n = 0;
    for (const f of form.getAll('files')) { if (!f || !f.name) continue;
      await box.put('./inbox/' + Date.now() + '-' + (n++) + '/' + encodeURIComponent(f.name), new Response(f, {headers: {'content-type': f.type || 'application/octet-stream', 'x-name': encodeURIComponent(f.name)}})); }
  } catch (e) {}
  return Response.redirect('./?shared=1', 303);
}
