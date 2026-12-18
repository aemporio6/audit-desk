// Two tabs of the tool at once: only the first one saves. The second only shows, so an old copy can never overwrite newer work.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path'); const http = require('http');
const root = path.join(__dirname, '..');
const T = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.png': 'image/png', '.json': 'application/json' };
const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html'; try { const b = fs.readFileSync(path.join(root, u)); r.setHeader('content-type', T[path.extname(u)] || 'application/octet-stream'); r.end(b); } catch (e) { r.statusCode = 404; r.end(); } });
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } else console.log('PASS', m); };
srv.listen(0, async () => {
  const base = `http://127.0.0.1:${srv.address().port}/`; const b = await chromium.launch(); const ctx = await b.newContext();
  try {
    const p1 = await ctx.newPage(); await p1.route('https://**', r => r.abort()); await p1.goto(base); await p1.waitForFunction(() => window.AD_BOOTED, null, { timeout: 30000 });
    const p2 = await ctx.newPage(); await p2.route('https://**', r => r.abort()); await p2.goto(base); await p2.waitForFunction(() => window.AD_BOOTED, null, { timeout: 30000 });
    const r1 = await p1.evaluate(() => AD_API.readOnly()), r2 = await p2.evaluate(() => AD_API.readOnly());
    ok(r1 === false && r2 === true, `first tab saves, second tab only shows (${r1}, ${r2})`);
    // the second tab tries to save an old copy: nothing reaches the stored data
    await p1.evaluate(async () => { K.reg.Team.push('Team From Tab One'); await save('reg'); });
    await p2.evaluate(async () => { K.reg.Team = ['Old copy']; await save('reg'); });
    const kept = await p1.evaluate(() => new Promise(res => { const q = indexedDB.open('audit-desk'); q.onsuccess = () => { const g = q.result.transaction('kv').objectStore('kv').get('reg'); g.onsuccess = () => res(g.result); }; }));
    ok(kept && kept.Team.includes('Team From Tab One') && !kept.Team.includes('Old copy'), 'an old copy in the second tab does not overwrite the saved data');
    const sv = await p1.evaluate(() => { K.prefs.ocrc = { x: 'y'.repeat(300000) }; K.prefs.seen = { a: 1 }; const v = syncView('prefs'); const out = { ocr: 'ocrc' in v, seen: 'seen' in v, len: JSON.stringify(v).length, keep: !!K.prefs.ocrc }; delete K.prefs.ocrc; return out; });
    ok(!sv.ocr && !sv.seen && sv.len < 250000 && sv.keep, 'device caches (picture text, seen files) are not shared, so settings stay small enough to share ' + JSON.stringify(sv));
    // when the first tab is closed, a reload makes the other tab the one that saves
    await p1.close(); await p2.reload(); await p2.waitForFunction(() => window.AD_BOOTED, null, { timeout: 30000 });
    ok(await p2.evaluate(() => AD_API.readOnly()) === false, 'after the other tab is closed, a reload saves again');
  } catch (e) { fails++; console.log('FAIL', e.message); }
  await b.close(); srv.close(); console.log(fails ? `\n${fails} FAILED` : '\nALL TAB TESTS PASS'); process.exitCode = fails ? 1 : 0;
});
