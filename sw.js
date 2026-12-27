// Keeps the whole app on the device. A new version is fetched in the background and used the next time it is opened.
const NAME = 'visor-5879ae6b27', FILES = ["./", "app.js", "app.webmanifest", "backup.js", "fonts.css", "fonts/cabin-latin-ext.woff2", "fonts/cabin-latin.woff2", "fonts/librecaslontext-latin-ext.woff2", "fonts/librecaslontext-latin.woff2", "free.js", "icon-180.png", "icon-192.png", "icon-512.png", "lib/jszip.min.js", "lib/mammoth.browser.min.js", "lib/marked.min.js", "lib/pdf.min.js", "lib/pdf.worker.min.js", "lib/purify.min.js", "library.js", "ocr.js", "ocr/core.wasm.js", "ocr/eng.traineddata.gz", "ocr/spa.traineddata.gz", "ocr/tesseract.min.js", "ocr/worker.min.js", "phone.js", "read.js", "style.css"], LATER = f => f.startsWith('ocr/'), get = f => new Request(f, { cache: 'reload' });
// The reader itself is stored in one go; the parts that read text from pictures (the heaviest) come after it
self.addEventListener('install', e => e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES.filter(f => !LATER(f)).map(get))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil((async () => {
  const c = await caches.open(NAME), old = (await caches.keys()).filter(k => k.startsWith('visor-') && k !== NAME);
  for (const k of old) { for (const f of FILES.filter(LATER)) { const r = await (await caches.open(k)).match(f); if (r) await c.put(f, r); } await caches.delete(k); }
  await self.clients.claim();
})()));
// The page asks at every start: whatever is missing is fetched again, and it is told whether all is here
async function whole() { const c = await caches.open(NAME); let ready = true; for (const f of FILES) if (!await c.match(f)) try { await c.add(get(f)); } catch { ready = false; } return ready; }
self.addEventListener('message', e => { if (e.data === 'check') e.waitUntil(whole().then(ready => e.source?.postMessage({ ready }))); });
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  e.respondWith((async () => { const c = await caches.open(NAME), had = await c.match(r.mode === 'navigate' ? './' : r, { ignoreSearch: true }); if (had) return had; const got = await fetch(r); if (got.ok && got.status === 200 && r.mode !== 'navigate' && !r.url.includes('/free/')) c.put(r, got.clone()).catch(() => {}); return got; })());
});
