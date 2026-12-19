/* Audit Desk — reads big files in the background (v3.42), so the screen never freezes while a 1–10 MB sheet is read.
   Same reader as the page (lib/engine.js + SheetJS), so the result is exactly the same. */
importScripts('xlsx.full.min.js', 'engine.js');
self.onmessage = e => { const { id, name, buf } = e.data || {}; try { const r = self.AD.ingest(name, buf); self.postMessage({ id, r }); } catch (err) { self.postMessage({ id, err: String(err && err.message || err) }); } };
