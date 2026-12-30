// Tests the Cloudflare helper (helper/worker.js) with Google and Drive faked. node test/helper.test.mjs
import W from '../helper/worker.js';
// the clock always says 14:00 UTC here: between 03:00 and 09:00 the real morning e-mail is due and was counted as a wrong one (30-12)
{ const R = Date, D0 = new R(); const off = R.UTC(D0.getUTCFullYear(), D0.getUTCMonth(), D0.getUTCDate(), 14) - R.now(); globalThis.Date = class extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + off); } static now() { return R.now() + off; } }; }
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const store = new Map(); const AD = { get: async k => store.has(k) ? store.get(k) : null, put: async (k, v) => { store.set(k, v); } };
const env = { GOOGLE_CLIENT_ID: 'cid', GOOGLE_CLIENT_SECRET: 'sec', ALLOWED_ORIGIN: 'https://aemporio6.github.io', AD };
let driveFiles = [{ id: 'F1', name: 'txn.csv', mimeType: 'text/csv', modifiedTime: '2026-12-01T00:00:00Z' }]; const mails = []; let who = 'owner@x.com';
globalThis.fetch = async (u, o = {}) => { u = String(u);
  const R = (j, s = 200) => new Response(JSON.stringify(j), { status: s, headers: { 'Content-Type': 'application/json' } });
  if (u.includes('oauth2.googleapis.com/token')) { const p = new URLSearchParams(o.body); if (p.get('client_secret') !== 'sec') return R({ error: 'bad' }, 400); return p.get('grant_type') === 'authorization_code' ? R({ access_token: 'AT', expires_in: 3600, refresh_token: 'RT-' + p.get('code'), scope: 'drive gmail.send' }) : R({ access_token: 'AT2', expires_in: 3600 }); }
  if (u.includes('userinfo')) return R({ email: who });
  if (u.includes('changes/startPageToken')) return R({ startPageToken: '1' });
  if (u.includes('drive/v3/changes')) { const c = globalThis.CH || []; globalThis.CH = []; return R({ changes: c, newStartPageToken: '2' }); }
  { const m = /drive\/v3\/files\/([A-Za-z0-9_-]+)\?fields=id,name,parents/.exec(u); if (m) return R({ SUB: { name: 'VOZU', parents: ['ROOTROOTROOT'] }, SAL: { name: 'Salary', parents: ['ROOTROOTROOT'] }, ELSE: { name: 'Family', parents: [] } }[m[1]] || {}); }
  if (u.includes('drive/v3/files')) { const q = new URL(u).searchParams.get('q'); return R({ files: q.includes("'ROOT'") ? [{ id: 'SUB', name: 'VOZU', mimeType: 'application/vnd.google-apps.folder' }] : q.includes("'SUB'") ? driveFiles : [] }); }
  if (u.includes('gmail.googleapis.com')) { mails.push(JSON.parse(o.body)); return R({ id: 'm1' }); }
  return R({}, 404); };
const call = (path, body, origin = env.ALLOWED_ORIGIN) => W.fetch(new Request('https://h.workers.dev' + path, { method: body ? 'POST' : 'GET', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }), env, {}).then(async r => ({ s: r.status, j: await r.json().catch(() => ({})) }));
const t = await W.fetch(new Request('https://h.workers.dev/'), env, {}); ok((await t.text()).includes('running'), 'helper says it is running');
ok((await call('/exchange', { code: 'c1' }, 'https://evil.example')).s === 403, 'other websites are refused');
const ex = await call('/exchange', { code: 'c1' }); ok(ex.s === 200 && ex.j.refresh_token === 'RT-c1' && /^[0-9a-f]{48}$/.test(ex.j.helper_key), 'connect gives a long key and a helper key');
const key = ex.j.helper_key; ok(store.get('owner') === 'owner@x.com' && store.get('rt') === 'RT-c1', 'owner and key kept in the helper');
who = 'stranger@y.com'; const ex2 = await call('/exchange', { code: 'c2' }); ok(ex2.j.helper_key === null && store.get('rt') === 'RT-c1', 'another Google account cannot take over the hourly checks'); who = 'owner@x.com';
ok((await call('/refresh', { refresh_token: 'RT-c1' })).j.access_token === 'AT2', 'refresh still works');
ok((await call('/watch', { key: 'wrong', folders: [{ id: 'ROOTxxxxxxxxxxxxxx' }] })).s === 401, 'wrong key refused');
ok((await call('/watch', { key, folders: [{ id: 'ROOT', name: 'Audits' }, { id: 'bad id!' }] })).s === 200 && JSON.parse(store.get('folders')).length === 0, 'folder IDs are checked');
await call('/watch', { key, folders: [{ id: 'ROOTROOTROOT', name: 'Audits' }] });
// fake drive keyed by ROOT: the id check needs 10+ chars, so rename in the fake
globalThis.fetch = (f => async (u, o) => f(String(u).replace('ROOTROOTROOT', 'ROOT'), o))(globalThis.fetch);
let r = await call('/run', { key }); ok(r.j.ok && r.j.fresh === 0 && mails.length === 0, 'first check only remembers what is there (no email)');
const CF = (id, name, par, x = {}) => ({ fileId: id, file: { id, name, mimeType: 'text/csv', modifiedTime: '2026-12-11T10:00:00Z', createdTime: new Date().toISOString(), parents: [par], ...x } });
await call('/watch', { key, folders: [{ id: 'ROOTROOTROOT', name: 'Audits' }], never: ['SALSALSALSAL'] }); store.set('foldersNo', '["SAL"]');
globalThis.CH = [CF('F2', 'orders.csv', 'SUB'), CF('F8', 'passport.jpg', 'ELSE'), CF('F9', 'pay.csv', 'SAL')];
r = await call('/run', { key }); ok(r.j.fresh === 1 && mails.length === 1, 'a new file in an audit folder is found (one email); files elsewhere and in a never-read folder are left alone');
globalThis.CH = [CF('F2', 'orders.csv', 'SUB', { modifiedTime: '2026-12-12T10:00:00Z' })]; r = await call('/run', { key }); ok(r.j.fresh === 1 && mails.length === 1, 'a file that was only edited is noted, without another email'); await call('/news', { key, clear: true }); globalThis.CH = [CF('F2', 'orders.csv', 'SUB', { modifiedTime: '2026-12-13T10:00:00Z' })]; await call('/run', { key });
const raw = Buffer.from(mails[0].raw.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString(); ok(raw.includes('To: owner@x.com') && raw.includes('VOZU/orders.csv'), 'email goes to the owner and names the file');
r = await call('/run', { key }); ok(r.j.fresh === 0 && mails.length === 1, 'nothing new → no second email');
const n = await call('/news', { key }); ok(n.j.news.length === 1 && n.j.connected && n.j.lastRun.ok, 'the tool can read what is new');
await call('/news', { key, clear: true }); ok((await call('/news', { key })).j.news.length === 0, 'news cleared after the tool read it');
ok((await call('/status', { key, month: 'November 2026', missing: [{ acct: 'VOZU', need: ['bank statement'] }], text: 'Files needed', summary: '1 mistake' })).j.ok, 'status kept for the reminders');
// ---- own server: backups into Drive while the tool is closed, morning message ----
const bkDrive = {}; let up = 0, trashed = 0; const SK = 'adk_' + 'a'.repeat(48);
globalThis.fetch = (f => async (u, o = {}) => { u = String(u); const R = (j, s = 200) => new Response(JSON.stringify(j), { status: s, headers: { 'Content-Type': 'application/json' } });
  if (u.startsWith('https://audit.moreorderz.com/api/')) { if ((o.headers || {})['X-Api-Key'] !== SK) return R({ error: 'bad_key' }, 403);
    if (u.endsWith('r=night')) return R({ night: globalThis.NIGHT || null }); if (u.endsWith('r=access')) return R({ ok: true, alerts: [], fails: 0 });
    if (u.endsWith('r=backups')) return R({ backups: [{ date: '2026-12-16', sha256: 's16' }, { date: '2026-12-17', sha256: 's17' }] });
    if (u.includes('/file')) return new Response(new Uint8Array([31, 139, 8, 0])); }
  if (u.includes('upload/drive/v3/files')) { up++; return R({ id: 'U' + up }); }
  if (u.includes('drive/v3/files') && (o.method || 'GET') === 'GET') { const q = new URL(u).searchParams.get('q') || ''; if (q.includes(' Backups')) return R({ files: [{ id: 'BKF' }] }); if (q.includes("'BKF' in parents")) return R({ files: [{ id: 'old', appProperties: { adBackup: '1', date: '2025-06-03', sha256: 'x' } }, { id: 'same', appProperties: { adBackup: '1', date: '2026-12-16', sha256: 's16' } }] }); }
  if (/drive\/v3\/files\/[^?]+$/.test(u) && o.method === 'PATCH') { trashed++; return R({}); }
  return f(u, o); })(globalThis.fetch);
ok((await call('/server', { key, url: 'https://evil.example/api', server_key: SK })).s === 400, 'only your own server address is accepted');
ok((await call('/server', { key, url: 'https://audit.moreorderz.com/api', server_key: SK })).j.ok, 'the tool gives the helper a server key');
const bs = await call('/backup-sync', { key }); ok(bs.j.added === 1 && bs.j.removed === 1 && up === 1 && trashed === 1, 'backups: the missing day is copied into Drive, the dropped one goes to the bin, the same one is left alone');
await call('/status', { key, month: 'December 2026', missing: [{ acct: 'VOZU', need: ['bank statement'] }], text: '', summary: '', board: [{ acct: 'VCOM', month: 'Nov 2026', profit: 123456, bad: 2, warn: 1 }, { acct: 'Mani', month: 'Oct 2026', profit: 5000, lock: true }] });
const before = mails.length; const mo = await call('/morning', { key }); const last = Buffer.from(mails[mails.length - 1].raw.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString();
ok(mo.j.ok && mails.length === before + 1, 'morning message sent');
ok(last.includes('VCOM · Nov 2026: profit £1,234.56 · 2 mistakes') && last.includes('Mani · Oct 2026: profit £50.00 · locked') && last.includes('VOZU: bank statement') && last.includes('BACKUPS: 2 kept, newest 2026-12-17'), 'morning message names accounts, missing files and backups');
globalThis.NIGHT = { runText: ['MONTH RUN · Nov 2026: 1 of 2 accounts final', '✓ Bizmart UK: profit £987.65 · final'], ok: true, at: new Date().toISOString(), files: 137, mistakes: 3, ledgerAllOk: true, rows: [1, 2, 3], checks: [1], latest: [{ acct: 'Bizmart UK', month: '2026-11', profit: 98765, bad: 3, warn: 0, lock: false }] };
await call('/morning', { key }); const m2 = Buffer.from(mails[mails.length - 1].raw.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString();
ok(m2.includes('MONTH RUN · Nov 2026: 1 of 2 accounts final') && m2.includes('✓ Bizmart UK: profit £987.65 · final'), 'morning message has the month run, account by account');
ok(m2.includes('NIGHT AUDIT on the server') && m2.includes('137 files read') && m2.includes('Bizmart UK · 2026-11: profit £987.65 · 3 mistakes'), 'morning message uses last night\'s server audit');
globalThis.NIGHT = { ok: false, at: new Date().toISOString(), why: 'No Google Drive pass' }; await call('/morning', { key }); const m3 = Buffer.from(mails[mails.length - 1].raw.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString();
ok(m3.includes('NIGHT AUDIT: did not run last night – No Google Drive pass'), 'morning message says when the night audit did not run');
// ---- the 50-request limit of the free plan: the fixed jobs always run, whatever happens in Drive ----
{ const jobs = async (hour, setup) => { const RD = Date; const at = RD.parse(`2027-01-15T${String(hour).padStart(2, '0')}:00:10Z`); globalThis.Date = class extends RD { constructor(...a) { super(...(a.length ? a : [at])); } static now() { return at; } }; let n = 0; const f = globalThis.fetch; globalThis.fetch = (u, o) => { if (++n > 50) throw new Error('Too many subrequests by single Worker invocation'); return f(u, o); };
    try { if (setup) setup(); const w = []; await W.scheduled({}, env, { waitUntil: p => w.push(p) }); await Promise.all(w); } finally { globalThis.fetch = f; globalThis.Date = RD; } return { n, last: JSON.parse(store.get('lastRun')) }; };
  let passes = 0; globalThis.fetch = (f => async (u, o = {}) => { if (String(u).includes('r=night/token')) { passes++; return new Response('{}', { status: globalThis.NP || 200 }); } return f(u, o); })(globalThis.fetch);
  const many = () => { globalThis.CH = Array.from({ length: 90 }, (_, i) => CF('X' + i, `f${i}.csv`, 'DEEP' + i)); };
  const a1 = await jobs(20, many); ok(passes === 1 && a1.last.jobs.night.ok && a1.n <= 50, `90 changes in Drive at night: the night pass is still given (${a1.n} requests)`); ok(!a1.last.ok && /next hour/.test(a1.last.why), 'a look that did not finish says so');
  await jobs(21); ok(passes === 1, 'the night pass is given once a night'); store.delete('nightDay'); globalThis.NP = 500; await jobs(20); globalThis.NP = 200; await jobs(21); ok(passes === 3 && store.get('nightDay') === '2027-01-15', 'a pass that failed is tried again an hour later');
  globalThis.fetch = (f => async (u, o = {}) => { u = String(u); if (u.endsWith('r=backups')) return new Response(JSON.stringify({ backups: Array.from({ length: 30 }, (_, i) => ({ date: '2026-11-' + String(i + 1).padStart(2, '0'), sha256: 'h' + i })) })); if (u.includes('upload/drive/v3/files')) { const m = /"date":"([^"]+)","sha256":"([^"]+)"/.exec(await new Response(o.body).text()); (globalThis.UPS = globalThis.UPS || []).push({ id: 'u' + m[1], appProperties: { date: m[1], sha256: m[2] } }); return new Response('{"id":"u"}'); } if (u.includes('BKF') && u.includes('files?')) return new Response(JSON.stringify({ files: globalThis.UPS || [] })); return f(u, o); })(globalThis.fetch);
  const b1 = await jobs(22), k1 = globalThis.UPS.length; const b2 = await jobs(23), k2 = globalThis.UPS.length; ok(b1.n <= 50 && k1 > 10 && k1 < 30 && !b1.last.jobs.backup.ok && k2 === 30 && b2.last.jobs.backup.ok, `30 backups to copy: ${k1} in the first hour, the rest in the next, none twice`);
  const m0 = mails.length; await jobs(3, many); ok(mails.length === m0 + 1, 'the morning message goes out on a busy day too'); await jobs(4); ok(mails.length === m0 + 1, 'and only once'); }
console.log(fails ? `${fails} FAILED` : 'ALL HELPER TESTS PASS'); process.exitCode = fails ? 1 : 0;
