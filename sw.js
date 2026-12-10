// KomaPaint service worker: the app works offline after the first visit.
// Bump VERSION when you ship new files so installed copies refresh.
const VERSION = 'komapaint-v7';
const CORE = ["./", "./index.html", "./manifest.webmanifest", "./Icons/icon.svg", "./Icons/icon-192.png", "./Icons/icon-512.png", "./Icons/icon-maskable-512.png", "./Icons/apple-touch-icon.png", "./Icons/icon-144.png", "./Icons/icon-384.png", "./offline.html", "./style.css?v=k4p", "./motion.css?v=m2", "./csp.css?v=c1", "./modern.css?v=n1", "./launcher.css?v=l1", "./editor-motion.css?v=e2", "./features.css?v=f1", "./script.js?v=k7p", "./brushes.js?v=k2", "./anim.js?v=anim3", "./motion.js?v=m1", "./menu2.js?v=n1", "./launcher.js?v=l1", "./editor-motion.js?v=e2", "./docs.js?v=f1", "./persp.js?v=f1", "./refwin.js?v=f1", "./studio.js?v=f1", "./pwa.js?v=p1"];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => Promise.all(CORE.map(u => c.add(new Request(u, { cache: 'reload' })).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('komapaint-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('message', e => { if (e.data === 'skipWaiting') self.skipWaiting(); });

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;                      // fonts / CDNs etc. go straight to the network
  if (req.mode === 'navigate') {                                   // pages: network first (fresh), cached copy when offline
    e.respondWith(fetch(req).then(r => { const c = r.clone(); caches.open(VERSION).then(ch => ch.put('./index.html', c)); return r; })
      .catch(() => caches.match('./index.html').then(r => r || caches.match('./offline.html'))));
    return;
  }
  e.respondWith(caches.match(req).then(hit => {                    // files: cached copy now, refreshed in the background
    const net = fetch(req).then(r => { if (r && r.ok) { const c = r.clone(); caches.open(VERSION).then(ch => ch.put(req, c)); } return r; }).catch(() => hit);
    return hit || net;
  }));
});
