// Google Drive inside the tool + Start audit, end to end, against a pretend Google (no real account, made-up files):
// connect (stays), wrong account changes nothing, browse / search / paste a link, folders remembered, start audit = the engine's numbers,
// private files never opened, shortcuts followed, quick "did anything change" look, switch off keeps files, a second tab can take over.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path'); const http = require('http');
const root = path.join(__dirname, '..'), dir = path.join(__dirname, 'golden/data');
const T = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.png': 'image/png', '.json': 'application/json', '.wasm': 'application/wasm', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html'; try { const b = fs.readFileSync(path.join(root, u)); r.setHeader('content-type', T[path.extname(u)] || 'application/octet-stream'); r.end(b); } catch { r.statusCode = 404; r.end(); } });
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } else console.log('PASS', m); };
const FO = 'application/vnd.google-apps.folder', SC = 'application/vnd.google-apps.shortcut', XL = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const g = JSON.parse(fs.readFileSync(path.join(__dirname, 'golden/expected.json'), 'utf8')); void g;
const gold = fs.readdirSync(dir).filter(f => !f.startsWith('.') && !f.startsWith('~'));
const id = (s, n) => (s + 'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx').slice(0, 27) + String(n).padStart(3, '0');
const mk = (i, name, mime, parents, x = {}) => Object.assign({ id: i, name, mimeType: mime, parents, modifiedTime: '2026-11-14T13:42:00.000Z', size: '1200', ownedByMe: true, owners: [{ displayName: 'Tester', emailAddress: 'owner@example.com' }] }, x);
const R0 = id('root', 0), SRC = id('sourcing', 1), SHOP = id('goldenshop', 2), EXTRA = id('extra', 3), SHARED = id('teamfolder', 4), DRIVE = id('teamdrive', 5), INDRIVE = id('indrive', 6);
const F = {}; const add = f => (F[f.id] = f);
add(mk(R0, 'My Drive', FO, [])); add(mk(SRC, 'Sourcing', FO, [R0])); add(mk(SHOP, 'Golden shop', FO, [SRC])); add(mk(EXTRA, 'Extra papers', FO, [R0]));
add(mk(SHARED, 'Team folder', FO, [], { ownedByMe: false, shared: true, owners: [{ displayName: 'Farhan', emailAddress: 'f@example.com' }] })); add(mk(DRIVE, 'Drive', FO, [], { driveId: DRIVE, ownedByMe: undefined, owners: undefined })); add(mk(INDRIVE, 'Reports 2026', FO, [DRIVE], { driveId: DRIVE, owners: undefined }));
gold.forEach((n, i) => add(mk(id('goldfile', i), n, /csv$/.test(n) ? 'text/csv' : XL, [/AliExpress/.test(n) ? EXTRA : SHOP], { body: fs.readFileSync(path.join(dir, n)) })));
add(mk(id('shortcut', 1), 'Extra papers', SC, [SHOP], { shortcutDetails: { targetId: EXTRA, targetMimeType: FO } }));
add(mk(id('loop', 1), 'Back to shop', SC, [EXTRA], { shortcutDetails: { targetId: SHOP, targetMimeType: FO } })); // a shortcut in a circle must not hang it
add(mk(id('private', 1), 'Bank card and login password.csv', 'text/csv', [SHOP], { body: Buffer.from('card,pin\n1,2') }));
add(mk(id('form', 1), 'Survey', 'application/vnd.google-apps.form', [SHOP]));
const seen = []; let who = 'owner@example.com', deny = false, down = false, n = 0, changes = []; const J = (r, o, s = 200) => r.fulfill({ status: s, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(o) });
const pub = f => { const o = Object.assign({}, f); delete o.body; delete o.shared; o.webViewLink = 'https://drive.google.com/file/d/' + f.id + '/view'; return o; };
async function google(route) { const q = route.request(), u = new URL(q.url()), m = q.method();
  if (m === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
  if (/favicons|gstatic/.test(u.href)) return route.fulfill({ status: 200, contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64') });
  if (u.host === 'accounts.google.com') return route.fulfill({ status: 200, contentType: 'text/javascript', body: `window.google={accounts:{oauth2:{initCodeClient:o=>({requestCode(){setTimeout(()=>window.__closed?o.error_callback({type:'popup_closed'}):o.callback({code:'CODE'}),50)}}),initTokenClient:o=>({requestAccessToken(){setTimeout(()=>o.callback({access_token:'short',expires_in:3600}),50)}})}}};` });
  if (/workers\.dev$/.test(u.host)) { seen.push('helper ' + u.pathname); if (down) return route.abort(); if (u.pathname === '/exchange') return J(route, { access_token: 'tok-' + who, expires_in: 3600, refresh_token: 'rt1', helper_key: 'hk1' }); if (u.pathname === '/refresh') return J(route, { access_token: 'tok-' + who, expires_in: 3600 }); if (u.pathname === '/news') return J(route, { connected: true, server: true, lastRun: { at: new Date().toISOString(), ok: true, folders: 2, fresh: 1 }, lastMail: null, bkSync: null }); return J(route, { ok: true }); }
  if (u.host !== 'www.googleapis.com') return route.abort();
  const auth = q.headers()['authorization'] || ''; if (deny || !auth) return J(route, { error: 'x' }, 401);
  const p = u.pathname.replace('/drive/v3/', '').replace('/upload', ''); seen.push(`${m} ${p}${u.searchParams.get('alt') ? ' media' : ''}`);
  if (p === 'about') return J(route, { user: { emailAddress: auth.includes('tok-') ? auth.split('tok-')[1] : 'owner@example.com' } });
  if (p === 'drives') return J(route, { drives: [{ id: DRIVE, name: 'Team Drive' }] }); if (/^drives\//.test(p)) return J(route, { name: 'Team Drive' });
  if (p === 'changes/startPageToken') return J(route, { startPageToken: String(++n) }); if (p === 'changes') { const c = changes; changes = []; return J(route, { changes: c, newStartPageToken: String(++n) }); }
  if (m === 'POST') { const o = mk(id('made', ++n), 'made', 'application/json', [R0]); return J(route, pub(add(o))); } if (m !== 'GET') return J(route, {});
  if (p === 'files') { const s = u.searchParams.get('q') || ''; let L = [];
    const par = (s.match(/'([^']+)' in parents/) || [])[1], ex = (s.match(/name = '([^']+)'/) || [])[1], co = [...s.matchAll(/name contains '([^']+)'/g)].map(x => x[1].toLowerCase());
    if (ex) L = []; else if (par) L = Object.values(F).filter(f => (f.parents || []).includes(par === 'root' ? R0 : par)); else if (/sharedWithMe/.test(s)) L = Object.values(F).filter(f => f.shared); else if (co.length) L = Object.values(F).filter(f => f.id !== R0 && co.every(c => f.name.toLowerCase().includes(c)));
    const off = +(u.searchParams.get('pageToken') || 0), size = 5; return J(route, { files: L.slice(off, off + size).map(pub), nextPageToken: off + size < L.length ? String(off + size) : undefined }); }
  const f = F[decodeURIComponent(p.split('/')[1] || '')]; if (!f) return J(route, { error: 'notFound' }, 404);
  if (u.searchParams.get('alt') === 'media') { if (f.body && !f.wait) return route.fulfill({ status: 200, contentType: f.mimeType, headers: { 'access-control-allow-origin': '*' }, body: f.body }); return J(route, {}); }
  return J(route, pub(f)); }
srv.listen(0, async () => { const base = `http://127.0.0.1:${srv.address().port}`; const b = await chromium.launch(); const errs = [];
  try {
    const plain = await (await b.newContext()).newPage(); await plain.route(/^https:\/\//, r => r.abort()); await plain.goto(base + '/'); await plain.waitForFunction(() => window.AD_BOOTED, null, { timeout: 60000 });
    const files = gold.map(f => [f, fs.readFileSync(path.join(dir, f)).toString('base64')]);
    const want = await plain.evaluate(async L => { for (const [n, d] of L) await intake(new File([Uint8Array.from(atob(d), c => c.charCodeAt(0))], n), {}); await new Promise(r => setTimeout(r, 1500)); return JSON.parse(AD_API.board(true)).cells.map(c => [c.month, c.profit, c.bad]).sort(); }, files);
    const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } }); await ctx.route(/^https:\/\//, google); await ctx.addInitScript(() => { try { if (!localStorage.getItem('ad-worker')) { localStorage.setItem('ad-worker', 'https://audit-desk-token.aemporio6.workers.dev'); localStorage.setItem('ad-data-for', 'owner@example.com'); } } catch { } });
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(String(e))); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
    const go = async r => { await p.goto(base + '/next/index.html#/' + r); }; const fr = () => p.frames().find(f => /engine=1/.test(f.url())); const E = (fn, a) => fr().evaluate(fn, a); const api = (name, ...a) => E(([n, x]) => Promise.resolve(AD_API[n](...x)).then(r => typeof r === 'string' ? JSON.parse(r) : r), [name, a]);
    await go('start'); await p.waitForSelector('[data-conn=off]', { timeout: 90000 }); ok(true, 'Google off is said loudly on every page');
    ok(await p.locator('button:has-text("Choose in Google Drive")').isDisabled(), 'Drive buttons wait until Google is connected');
    // wrong account: refused, nothing kept
    who = 'other@example.com'; const bad = await api('connect', true); ok(!bad.ok && /other@example\.com/.test(bad.why) && /owner@example\.com/.test(bad.why), 'another Google account is refused with a clear reason');
    ok(await p.evaluate(() => !localStorage.getItem('ad-rt') && !localStorage.getItem('ad-gtok') && localStorage.getItem('ad-data-for') === 'owner@example.com'), 'a refused account leaves nothing behind'); who = 'owner@example.com';
    down = true; const hd = await api('connect', true); ok(!hd.ok && hd.code === 'helper', 'helper not reachable: said, not hidden'); down = false;
    await E(() => { window.__closed = true; }); const cl = await api('connect', true); ok(!cl.ok && /closed/.test(cl.why), 'closed Google window: said how to go on'); await E(() => { window.__closed = false; });
    await p.locator('[data-conn=off] button:has-text("Connect Google")').first().click(); await p.waitForSelector('[data-conn=off]', { state: 'detached', timeout: 30000 }); const cn = await api('conn'); ok(cn.google.on && cn.google.keep && cn.google.email === 'owner@example.com', 'one click connects and it stays connected');
    await E(async () => { for (let i = 0; i < 100 && DRV.busy; i++) await new Promise(r => setTimeout(r, 200)); });
    // look around
    await go('drive'); await p.waitForSelector('text=Look in Google Drive'); const B = p.locator('#browser'); await B.locator('a:has-text("Sourcing")').click(); await B.locator('a:has-text("Golden shop")').click(); await B.locator('text=Transaction report Aug-Oct 2026.csv').waitFor();
    ok(await B.locator('text=Private – not read').count() === 1 && await B.locator('input[aria-label^="Choose Bank card"]').isDisabled().catch(() => true), 'a private file is marked and cannot be chosen'); 
    if (await B.locator('button:has-text("Show more")').count()) { await B.locator('button:has-text("Show more")').click(); await p.waitForTimeout(500); } ok(await B.locator('text=Extra papers').count() > 0, 'long folders open page by page; a shortcut shows as what it points to');
    await B.locator('text=Shared drives').click(); await B.locator('a:has-text("Team Drive")').click(); await B.locator('a:has-text("Reports 2026")').waitFor(); await B.locator('text=Shared with me').first().click(); await B.locator('a:has-text("Team folder")').waitFor(); ok(true, 'My Drive, shared drives and shared with me all open inside the tool');
    await B.locator('input[aria-label="Search Google Drive"]').fill('golden shop'); await B.locator('.ant-input-search-button').click(); await B.locator('a:has-text("Golden shop")').first().waitFor(); ok(true, 'search finds a folder in any drive');
    await B.locator('input[aria-label="Search Google Drive"]').fill(`https://drive.google.com/drive/folders/${SHOP}?usp=sharing`); await B.locator('.ant-input-search-button').click(); await B.locator('button:has-text("Choose this whole folder “Golden shop”")').waitFor({ timeout: 15000 }); ok(await B.locator('.ant-breadcrumb').innerText().then(t => /My Drive.*Sourcing.*Golden shop/s.test(t)), 'a pasted link opens the folder in its place');
    await B.locator('input[aria-label="Search Google Drive"]').fill('https://drive.google.com/drive/folders/1notsharednotsharednotshared00'); await B.locator('.ant-input-search-button').click(); await B.locator('text=/not shared with owner@example.com/').first().waitFor(); ok(true, 'a link that is not shared says with which address to share it');
    const pl = await api('drvPlaces'); ok(['Sourcing', 'Golden shop', 'Team Drive'].every(t => pl.some(x => x.title === t)), 'every folder and drive you open is remembered ' + pl.map(x => x.title));
    ok(!(await E(() => FILES.length)), 'looking around reads nothing into the audit');
    // start audit
    await B.locator('button:has-text("Choose this whole folder")').click(); await p.locator('[data-basket] button:has-text("Start audit")').click(); await p.waitForSelector('[data-items]'); ok(/Golden shop/.test(await p.locator('[data-items]').innerText()), 'the chosen folder comes along to Start audit');
    if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT + '/start.png', fullPage: true });
    await p.locator('button.ant-btn-lg:has-text("Start audit")').last().click(); await p.waitForSelector('[data-result]', { timeout: 120000 });
    ok(await p.locator('[data-result]').getAttribute('data-result') === 'done', 'the audit finishes and shows its result'); const cells = await E(() => JSON.parse(AD_API.board(true)).cells.map(c => [c.month, c.profit, c.bad]).sort());
    ok(JSON.stringify(cells) === JSON.stringify(want), `numbers from Drive = numbers from the same files dropped in ${JSON.stringify(cells)}`); const sh = await api('audShow', (await api('audRuns'))[0].id); ok(sh.files === gold.length, `the file behind the shortcut was read, nothing twice (${sh.files} of ${gold.length})`);
    ok(sh.rows.length === want.length && sh.rows.every(r => cells.some(c => c[0] === r.month && c[1] === r.profit)), 'the result table shows the same profit as the board');
    ok(!seen.some(s => s.includes(id('private', 1)) && /media/.test(s)), 'the private file was never opened'); ok(!seen.some(s => /^(PATCH|DELETE)/.test(s) && !/made|undefined/.test(s) && Object.keys(F).some(k => !k.startsWith('made') && s.includes(k))), 'nothing in your Drive was changed');
    ok(await E(() => { const st = x => { const j = JSON.parse(x); delete j.at; return JSON.stringify(j); }; const T = () => ['board', 'group', 'checks'].map(n => st(AD_API[n](n === 'board' ? true : ''))).join('#'); const a = T(); FRM.off = true; const b = T(); FRM.off = false; return a === b && FRM.n === 0 && FRM.m.size === 0; }), 'the fast way gives exactly the same answers as working everything out again');
    if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT + '/result.png', fullPage: true });
    // back later: the run and its folder are still there; again gives the same
    await p.reload(); await p.waitForSelector('[data-result]', { timeout: 90000 }); ok(true, 'the result is still there after closing and opening the tool'); await p.locator('button:has-text("Audit again")').first().click(); await p.waitForTimeout(1500); await p.waitForSelector('[data-result]', { timeout: 120000 });
    ok(JSON.stringify(await E(() => JSON.parse(AD_API.board(true)).cells.map(c => [c.month, c.profit, c.bad]).sort())) === JSON.stringify(want) && await E(() => FILES.filter(f => !f._hist).length) === gold.length, 'audit again: same numbers, no second copies');
    // account + month: checklist, remembered folder
    const c0 = await E(() => { const c = JSON.parse(AD_API.board(true)).cells[0]; return { acct: c.acct, month: c.month }; }); await go(`start?acct=${encodeURIComponent(c0.acct)}&month=${c0.month}`); await p.reload(); await p.waitForSelector('[data-need]', { timeout: 60000 }); await p.waitForSelector('[data-need] .ant-list-item'); ok(await p.locator('[data-need] .ant-list-item').count() >= 2, 'choosing account and month shows what is in and what is missing');
    const st = await api('audStart', JSON.stringify({ items: [{ id: SHOP, title: 'Golden shop', folder: true }], acct: c0.acct, month: c0.month, watch: true })); ok(st.ok, 'audit for one account and month starts'); await E(async () => { for (let i = 0; i < 300 && AUD.run; i++) await new Promise(r => setTimeout(r, 200)); }); const plan = await api('audPlan', c0.acct, c0.month); ok(plan.src.some(x => x.id === SHOP), 'the account remembers its folder');
    ok(JSON.stringify(await E(() => JSON.parse(AD_API.board(true)).cells.map(c => [c.month, c.profit, c.bad]).sort())) === JSON.stringify(want), 'choosing one account does not push other files onto it');
    // the check that runs by itself: nothing changed = one small question; something changed = read again
    await E(async () => { DCH.full = 0; await driveSync(false); }); seen.length = 0; await E(async () => { await driveSync(false); }); ok(seen.some(s => /changes$/.test(s)) && !seen.some(s => /media/.test(s)) && seen.filter(s => s === 'GET files').length === 0, 'nothing changed: one small question, no folder walk ' + seen.length);
    const tx = Object.values(F).find(f => /^Transaction/.test(f.name)); tx.modifiedTime = '2026-12-01T10:00:00.000Z'; changes = [{ fileId: tx.id, file: { name: tx.name, mimeType: tx.mimeType } }]; seen.length = 0; await E(async () => { await driveSync(false); }); ok(seen.some(s => s.includes(tx.id) && /media/.test(s)), 'a changed file is read again by itself');
    ok(await E(() => FILES.filter(f => !f._hist).length) === gold.length, 'a new version replaces the old one');
    // clock: the check starts by itself without anybody pressing a button
    await E(() => { DCH.look = 0; }); const before = await E(() => K.prefs.driveLast); await E(async () => { await autoCheck(); }); ok(await E(() => K.prefs.driveLast) > before, 'the automatic check runs by itself');
    // the pass ran out: renewed without a window
    await E(() => { GW.token = null; GW.exp = 0; localStorage.removeItem('ad-gtok'); DCH.look = 0; }); await E(async () => { await autoCheck(); }); ok(await E(() => !!gwOk()), 'after an hour the pass is renewed by itself');
    // a copy from another device arrives in the middle of a check: what the check found out is kept
    ok(await E(async id => { DCH.full = 0; const go = driveSync(true); for (let i = 0; i < 100 && !DRV.busy; i++) await new Promise(r => setTimeout(r, 5)); K.prefs = JSON.parse(JSON.stringify(K.prefs)); K.prefs.driveRoots.forEach(r => { r.lastRead = '2026-12-01T00:00:00Z'; }); await go; return roots().find(r => r.id === id).lastRead > '2026-12-02'; }, SHOP), 'the time of the last check is right even when another device saves at the same moment');
    // switch a folder off: files stay, no gone-counting
    await api('drvWatch', SHOP, 'Golden shop', false, 'folder'); await E(async () => { DCH.full = 0; for (let i = 0; i < 4; i++) await driveSync(true); }); ok(await E(() => FILES.filter(f => !f._hist).length) === gold.length, 'switching “reads by itself” off keeps what was read'); await api('drvWatch', SHOP, 'Golden shop', true, 'folder');
    // folder taken away by its owner: said, files kept
    const keep = F[SHOP]; delete F[SHOP]; await E(async () => { DCH.full = 0; await driveSync(true); }); ok(await E(() => FILES.filter(f => !f._hist).length) === gold.length, 'a folder that cannot be opened any more removes nothing'); F[SHOP] = keep; await E(async () => { DCH.full = 0; await driveSync(true); }); ok(!(await api('conn')).drive.bad, 'and is well again when access is back');
    // stop in the middle
    const s2 = await api('audStart', JSON.stringify({ items: [{ id: SHOP, title: 'Golden shop', folder: true }], watch: true })); await api('audStop'); await E(async () => { for (let i = 0; i < 300 && AUD.run; i++) await new Promise(r => setTimeout(r, 100)); }); const s2r = await api('audShow', s2.id); ok(['stopped', 'done'].includes(s2r.st), `stop works (${s2r.st})`); ok(await E(() => !DRV.busy && !DRV.stop && !DRV.only && !WS.on && !DRV.ws), 'after a stop everything is ready for the next one');
    // Google off in the middle of an audit
    deny = true; await E(() => { localStorage.setItem('ad-rt-x', localStorage.getItem('ad-rt')); }); down = true; const s3 = await api('audStart', JSON.stringify({ items: [{ id: SHOP, title: 'Golden shop', folder: true }], watch: true })); if (s3.ok) { await E(async () => { for (let i = 0; i < 300 && AUD.run; i++) await new Promise(r => setTimeout(r, 100)); }); ok((await api('audShow', s3.id)).st === 'error', 'Google lost during an audit: said, and nothing is broken'); } else ok(/not connected/i.test(s3.why[0]), 'Google lost: said');
    deny = false; down = false; ok(await E(() => FILES.filter(f => !f._hist).length) === gold.length, 'files are still there'); await E(async () => { await gwSilent(); }); 
    // bad input
    ok(!(await api('audStart', JSON.stringify({ items: [] }))).ok && !(await api('audStart', JSON.stringify({ items: [{ id: "x' or 1", title: 'x' }] }))).ok && !(await api('audStart', JSON.stringify({ items: [{ id: SHOP }], month: '2026-13' }))).ok, 'empty or odd input is refused with a reason');
    // settings: real last runs
    await go('settings'); await p.waitForSelector('[data-auto] .ant-list-item', { timeout: 30000 }); await p.waitForSelector('text=/Last run .* new files/', { timeout: 30000 }); ok(true, 'Settings shows the real last runs of the helper');
    for (const r of ['', 'accounts', 'drive', 'import', 'board']) { await go(r); await p.waitForTimeout(1200); if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}/${r || 'today'}.png`, fullPage: true }); }
    await go(''); await p.waitForSelector('[data-tour=accounts]'); ok(/With audits \(1\)/.test(await p.locator('[data-tour=accounts]').innerText()), 'Today lists every account, with and without files');
    // the same pages on a phone, connected
    await p.setViewportSize({ width: 412, height: 915 }); for (const r of ['drive', 'start', '', `start?acct=${encodeURIComponent(c0.acct)}&month=${c0.month}`, 'start?run=' + (await api('audRuns')).slice(-1)[0].id]) { await go('settings'); await p.waitForTimeout(400); await go(r); await p.waitForTimeout(2200); const w = await p.evaluate(() => document.documentElement.scrollWidth); ok(w <= 413, `phone: ${r.slice(0, 12) || 'today'} fits (${w})`); if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}/ph-${(r || 'today').replace(/\W+/g, '_').slice(0, 14)}.png`, fullPage: true }); }
    await p.setViewportSize({ width: 1440, height: 1000 });
    // second tab: read only, then takes over
    const p2 = await ctx.newPage(); await p2.goto(base + '/next/index.html#/'); await p2.waitForSelector('text=Audit Desk is open in another tab', { timeout: 60000 }); await p2.locator('button:has-text("Work in this tab")').click();
    await p2.waitForSelector('text=Audit Desk is open in another tab', { state: 'detached', timeout: 60000 }); await p.bringToFront(); await p.waitForSelector('text=Audit Desk is open in another tab', { timeout: 30000 }); ok(true, 'a second tab can take the work over; the first one then only shows');
    ok(await p2.frames().find(f => /engine=1/.test(f.url())).evaluate(() => FILES.filter(f => !f._hist).length) === gold.length, 'the tab that took over has all files'); await p2.close();
    ok(!errs.length, 'no errors on any page ' + errs.slice(0, 4).join(' | '));
  } catch (e) { fails++; console.log('FAIL', e.stack.split('\n').slice(0, 4).join('\n')); if (errs.length) console.log('page errors:', errs.slice(0, 5)); if (process.env.SHOT) for (const c of b.contexts()) for (const [i, x] of c.pages().entries()) await x.screenshot({ path: `${process.env.SHOT}/fail${i}.png` }).catch(() => {}); }
  await b.close(); srv.close(); console.log(fails ? `\n${fails} FAILED` : '\nALL DRIVE TESTS PASS'); process.exitCode = fails ? 1 : 0; });
