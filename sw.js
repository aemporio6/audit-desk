// Audit Desk service worker: opens like an app on the phone, works when the internet is weak,
// always takes the newest version when online (network first), and can show phone notifications.
const C = 'ad-v2';
self.addEventListener('install', e => { self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== self.location.origin || u.pathname.includes('/api/')) return; // data and other sites: never cached
  // pages (html) are always checked with the server (no old copy from the browser cache); hashed files may come from the cache
  const page = r.mode === 'navigate' || u.pathname.endsWith('.html') || u.pathname.endsWith('/');
  e.respondWith((page ? fetch(r.url, { cache: 'no-cache', credentials: 'same-origin' }) : fetch(r)).then(res => { if (res.ok) { const copy = res.clone(); caches.open(C).then(c => c.put(r, copy)); } return res; }).catch(() => caches.match(r, { ignoreSearch: r.mode === 'navigate' })));
});
// phone notifications: the tool keeps the helper address and key here (IndexedDB), the phone wakes this up now and then
const idb = () => new Promise((ok, no) => { const q = indexedDB.open('ad-sw', 1); q.onupgradeneeded = () => q.result.createObjectStore('kv'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
const get = async k => { const db = await idb(); return new Promise(ok => { const t = db.transaction('kv').objectStore('kv').get(k); t.onsuccess = () => ok(t.result); t.onerror = () => ok(null); }); };
const put = async (k, v) => { const db = await idb(); return new Promise(ok => { const t = db.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = ok; t.onerror = ok; }); };
async function check() {
  const cfg = await get('cfg'); if (!cfg || !cfg.url || !cfg.key) return;
  const r = await fetch(cfg.url + '/news', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: cfg.key }) }); if (!r.ok) return;
  const j = await r.json(), news = j.news || [], seen = (await get('seen')) || '';
  const fresh = news.filter(n => n.at > seen); if (!fresh.length) return;
  await put('seen', news[news.length - 1].at);
  await self.registration.showNotification('Audit Desk', { body: `${fresh.length} new file${fresh.length > 1 ? 's' : ''} in Google Drive. Open the tool to audit them.`, icon: /github\.io$/.test(self.location.hostname) ? 'icons/icon-192.png' : 'icons/icon-a-192.png', tag: 'ad-news' });
}
self.addEventListener('periodicsync', e => { if (e.tag === 'ad-news') e.waitUntil(check().catch(() => { })); });
self.addEventListener('message', e => { if (e.data && e.data.type === 'cfg') e.waitUntil(put('cfg', e.data.cfg)); if (e.data && e.data.type === 'test') e.waitUntil(self.registration.showNotification('Audit Desk', { body: e.data.body || 'Phone notifications are on.', icon: /github\.io$/.test(self.location.hostname) ? 'icons/icon-192.png' : 'icons/icon-a-192.png', tag: 'ad-test' })); });
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil(self.clients.matchAll({ type: 'window' }).then(L => L.length ? L[0].focus() : self.clients.openWindow('./'))); });
