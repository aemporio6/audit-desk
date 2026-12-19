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
    // sharing with other devices: an older shared copy never wipes newer work here; choices and Drive links from both sides are kept
    const sy = await p1.evaluate(async () => { const subs = {}; const writes = []; const fake = { doc: path => ({ onSnapshot: (cb) => { subs[path.split('/')[1]] = cb; return () => { }; }, set: async body => { writes.push(path); } }) };
      K.picks = { 'mine|tab|mkt_orders': { acct: 'a1', at: '2026-12-19T01:00:00Z' } }; K.prefs.driveRoots = [{ id: 'ROOTOLD', name: 'Old' }, { id: 'ROOTNEW', name: 'New link', fromLink: true, added: new Date().toISOString() }]; await save('picks', 'prefs');
      SYNC.got = new Set(); SYNC.dev = 'dhere'; syncStart(fake); await new Promise(r => setTimeout(r, 50));
      const snap = (k, data, at) => subs[k]({ fromCache: false, hasPendingWrites: false, exists: true, data: () => ({ data, at, dev: 'dother' }) });
      snap('prefs', { driveRoots: [{ id: 'ROOTOLD', name: 'Old' }], owner: 'x' }, Date.now() - 864e5);
      const keptPrefs = K.prefs.driveRoots.some(r => r.id === 'ROOTNEW');
      SYNC.got = new Set(['prefs']); snap('prefs', { driveRoots: [{ id: 'ROOTOLD', name: 'Old' }], owner: 'y' }, Date.now() + 1000); const keptRoot = K.prefs.driveRoots.some(r => r.id === 'ROOTNEW'); K.prefs.rootsGone = ['ROOTOLD']; SYNC.got = new Set(['prefs']); snap('prefs', { driveRoots: [{ id: 'ROOTOLD', name: 'Old' }], owner: 'z' }, Date.now() + 2000); const goneStays = !K.prefs.driveRoots.some(r => r.id === 'ROOTOLD');
      snap('picks', { 'theirs|tab|mkt_orders': { acct: 'b2', at: '2026-12-19T02:00:00Z' } }, Date.now()); const both = !!K.picks['mine|tab|mkt_orders'] && !!K.picks['theirs|tab|mkt_orders'];
      await new Promise(r => setTimeout(r, 900)); SYNC.db = null; return { keptPrefs, keptRoot, goneStays, both, wrote: writes.length > 0 }; });
    const fresh = await p1.evaluate(async () => { const subs = {}; const writes = []; const fake = { doc: path => ({ onSnapshot: cb => { subs[path.split('/')[1]] = cb; return () => { }; }, set: async body => { writes.push(path.split('/')[1]); } }) };
      SYNC.got = new Set(); for (const k in SAVED_AT) delete SAVED_AT[k]; SYNC.db = null; K.acc = []; await save('acc'); SYNC.dev = 'dfresh'; syncStart(fake); await new Promise(r => setTimeout(r, 50));
      subs.acc({ fromCache: false, hasPendingWrites: false, exists: true, data: () => ({ data: [{ id: 'real1', name: 'Real Shop' }], at: Date.now() - 864e5, dev: 'dother' }) });
      await new Promise(r => setTimeout(r, 900)); const got = K.acc.map(a => a.id); SYNC.db = null; return { got, pushedAcc: writes.includes('acc') }; });
    ok(fresh.got.includes('real1') && !fresh.pushedAcc, 'a fresh device (new address) takes your shared data and never pushes its empty start over it ' + JSON.stringify(fresh));
    ok(sy.keptPrefs && sy.keptRoot && sy.goneStays && sy.both, 'sharing: an older copy does not wipe newer work; Drive links and tab choices from both devices are kept ' + JSON.stringify(sy));
    // when the first tab is closed, a reload makes the other tab the one that saves
    await p1.close(); await p2.reload(); await p2.waitForFunction(() => window.AD_BOOTED, null, { timeout: 30000 });
    ok(await p2.evaluate(() => AD_API.readOnly()) === false, 'after the other tab is closed, a reload saves again');
  } catch (e) { fails++; console.log('FAIL', e.message); }
  await b.close(); srv.close(); console.log(fails ? `\n${fails} FAILED` : '\nALL TAB TESTS PASS'); process.exitCode = fails ? 1 : 0;
});
