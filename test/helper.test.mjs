// Tests the Cloudflare helper (helper/worker.js) with Google and Drive faked. node test/helper.test.mjs
import W from '../helper/worker.js';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const store = new Map(); const AD = { get: async k => store.has(k) ? store.get(k) : null, put: async (k, v) => { store.set(k, v); } };
const env = { GOOGLE_CLIENT_ID: 'cid', GOOGLE_CLIENT_SECRET: 'sec', ALLOWED_ORIGIN: 'https://aemporio6.github.io', AD };
let driveFiles = [{ id: 'F1', name: 'txn.csv', mimeType: 'text/csv', modifiedTime: '2026-12-01T00:00:00Z' }]; const mails = []; let who = 'owner@x.com';
globalThis.fetch = async (u, o = {}) => { u = String(u);
  const R = (j, s = 200) => new Response(JSON.stringify(j), { status: s, headers: { 'Content-Type': 'application/json' } });
  if (u.includes('oauth2.googleapis.com/token')) { const p = new URLSearchParams(o.body); if (p.get('client_secret') !== 'sec') return R({ error: 'bad' }, 400); return p.get('grant_type') === 'authorization_code' ? R({ access_token: 'AT', expires_in: 3600, refresh_token: 'RT-' + p.get('code'), scope: 'drive gmail.send' }) : R({ access_token: 'AT2', expires_in: 3600 }); }
  if (u.includes('userinfo')) return R({ email: who });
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
driveFiles = driveFiles.concat([{ id: 'F2', name: 'orders.csv', mimeType: 'text/csv', modifiedTime: '2026-12-11T10:00:00Z' }]);
r = await call('/run', { key }); ok(r.j.fresh === 1 && mails.length === 1, 'a new file is found and the owner gets one email');
const raw = Buffer.from(mails[0].raw.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString(); ok(raw.includes('To: owner@x.com') && raw.includes('VOZU/orders.csv'), 'email goes to the owner and names the file');
r = await call('/run', { key }); ok(r.j.fresh === 0 && mails.length === 1, 'nothing new → no second email');
const n = await call('/news', { key }); ok(n.j.news.length === 1 && n.j.connected && n.j.lastRun.ok, 'the tool can read what is new');
await call('/news', { key, clear: true }); ok((await call('/news', { key })).j.news.length === 0, 'news cleared after the tool read it');
ok((await call('/status', { key, month: 'November 2026', missing: [{ acct: 'VOZU', need: ['bank statement'] }], text: 'Files needed', summary: '1 mistake' })).j.ok, 'status kept for the reminders');
console.log(fails ? `${fails} FAILED` : 'ALL HELPER TESTS PASS'); process.exitCode = fails ? 1 : 0;
