#!/usr/bin/env node
// Audit Desk – night audit on the server (Hostinger, Node 22). 28-12: files already read are remembered (night-files.jsonl.gz), only new and changed ones are read;
// when the time is short the rest is read by the next 15-minute run. Before, 660 files were read from the start every night: 2.5 GB and never finished.
// Runs the tool's OWN code (index.html) without a screen: the same Drive check and the same audit as on the phone,
// so the night numbers are the tool's numbers. It only READS Google Drive (every write is refused here) and
// it never saves into the tool's data – it sends a short result to the Audit Desk server, which the morning email uses.
//
//   node night.js --when-pass           → cron every 15 minutes: runs only when the helper has given a Drive pass
//   node night.js                       → real run (settings in ~/audit_desk/night.json: { "api": "...", "key": "adk_..." })
//   node night.js --fake-drive DIR --state FILE.json --out FILE.json   → test run with local files (no network)
'use strict';
// note: keep the server's own time zone (UTC). Checked 17-12 on real sheets: the tool on the phone (Pakistan) and the
// server in UTC read Excel dates the same; forcing Asia/Karachi in Node moved some dates by a day.
if (process.env.AD_TZ) process.env.TZ = process.env.AD_TZ;
require('v8').setFlagsFromString('--max-old-space-size=2600'); // the server is shared with other programs
const fs = require('fs'), path = require('path'), os = require('os'), zlib = require('zlib'), readline = require('readline');
const { JSDOM, VirtualConsole } = require('jsdom');
const ROOT = process.env.AD_APP_DIR || path.resolve(__dirname, '..', '..');
const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const FAKE = arg('--fake-drive'), STATE = arg('--state'), OUT = arg('--out');
const LOCAL = !!STATE || (!!FAKE && !process.env.AD_NIGHT_CONFIG); // test run without the server
const T0 = Date.now(), log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const LIMIT_MS = +(process.env.AD_NIGHT_LIMIT_MS || 28 * 60e3);

const KEEP = process.env.AD_NIGHT_KEEP || (LOCAL ? '' : path.join(process.env.AD_NIGHT_CONFIG ? path.dirname(process.env.AD_NIGHT_CONFIG) : path.join(os.homedir(), 'audit_desk'), 'night-files.jsonl.gz')), READ_MS = +(process.env.AD_NIGHT_READ_MS || 14 * 60e3);
async function keepLoad(each) { if (!KEEP || !fs.existsSync(KEEP)) return; try { for await (const line of readline.createInterface({ input: fs.createReadStream(KEEP).pipe(zlib.createGunzip()), crlfDelay: Infinity })) if (line) each(line); } catch (e) { log('the kept files could not be read again, all are read from Drive: ' + e.message); } }
async function keepSave(lines) { if (!KEEP) return; const tmp = KEEP + '.new', z = zlib.createGzip({ level: 4 }), out = fs.createWriteStream(tmp, { mode: 0o600 }); z.pipe(out); const done = new Promise((ok, no) => { out.on('finish', ok); out.on('error', no); z.on('error', no); }); done.catch(() => { }); /* a full disk must not stop the audit itself */ for (const l of lines()) if (!z.write(l + '\n')) await Promise.race([new Promise(r => z.once('drain', r)), done]); z.end(); await done; fs.renameSync(tmp, KEEP); }

function settings() {
  const f = process.env.AD_NIGHT_CONFIG || path.join(os.homedir(), 'audit_desk', 'night.json');
  return JSON.parse(fs.readFileSync(f, 'utf8'));
}
async function api(S, p, opt = {}) {
  const r = await fetch(S.api + '/index.php?r=' + p.replace(/^\//, ''), Object.assign({}, opt, { headers: Object.assign({ 'Content-Type': 'application/json', 'X-Api-Key': S.key }, opt.headers || {}) }));
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(`server ${r.status}: ${j.message || ''}`); return j;
}

// a local folder that looks like Google Drive to the tool (tests)
function fakeDrive(dir) {
  const hide = (process.env.AD_FAKE_HIDE || '').split('|').filter(Boolean); // tests: files not in the folder, only in the tool's list
  const list = fs.readdirSync(dir).filter(n => !/^expected/i.test(n) && !hide.includes(n) && fs.statSync(path.join(dir, n)).isFile());
  const meta = n => ({ id: 'F_' + Buffer.from(n).toString('hex'), title: n, mimeType: /\.csv$/i.test(n) ? 'text/csv' : /\.xlsx?$/i.test(n) ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : /\.(jpe?g|png)$/i.test(n) ? 'image/jpeg' : 'application/octet-stream', modifiedTime: '2026-01-01T00:00:00Z' });
  return { async callTool(_, tool, i) {
    if (tool === 'get_file_metadata') return { structuredContent: i.fileId === 'FAKEROOT' ? { id: 'FAKEROOT', title: 'Golden', mimeType: 'application/vnd.google-apps.folder' } : meta(Buffer.from(i.fileId.slice(2), 'hex').toString()) };
    if (tool === 'search_files') return { structuredContent: { files: /FAKEROOT/.test(i.query) ? list.map(meta) : [] } };
    if (tool === 'download_file_content') return { structuredContent: { content: fs.readFileSync(path.join(dir, Buffer.from(i.fileId.slice(2), 'hex').toString())).toString('base64') } };
    throw Object.assign(new Error('read only: ' + tool), { code: 'read_only' });
  } };
}

async function run() {
  const S = LOCAL ? null : settings();
  let job;
  if (LOCAL) job = { state: STATE ? JSON.parse(fs.readFileSync(STATE, 'utf8')) : {}, token: 'fake', email: 'aemporio6@gmail.com' };
  else job = await api(S, '/night/job');
  // run by the server's 15-minute job: no fresh Drive pass = nothing to do (quietly)
  if (!job.token && process.argv.includes('--when-pass')) { return { ok: false, quiet: true }; }
  if (!job.token) { const r = { ok: false, at: new Date().toISOString(), why: 'No Google Drive pass from the helper tonight (it gives one at 01:00 Pakistan time).' }; if (!LOCAL) await api(S, '/night/result', { method: 'POST', body: JSON.stringify(r) }); log(r.why); return r; }
  if (job.encrypted) { const r = { ok: false, at: new Date().toISOString(), why: 'The data is locked with a passphrase, so the server cannot read it.' }; if (!LOCAL) await api(S, '/night/result', { method: 'POST', body: JSON.stringify(r) }); return r; }

  // the tool's page, with the Excel reader put inside (no network for scripts)
  let html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  html = html.replace(/<script src="lib\/([\w.\-]+\.js)"><\/script>/g, (m, f) => '<script>' + fs.readFileSync(path.join(ROOT, 'lib', f), 'utf8') + '</script>'); // every lib/ file is put inline (xlsx reader, engine)
  const errors = [], vc = new VirtualConsole(); vc.on('jsdomError', e => { if (!/Not implemented|Could not parse CSS/.test(String(e && e.message))) errors.push(String(e && e.message).slice(0, 300)); });
  const nodeFetch = globalThis.fetch;
  const dom = new JSDOM(html, { url: 'https://audit.moreorderz.com/', runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(w) {
      const { indexedDB, IDBKeyRange } = require('fake-indexeddb'); w.indexedDB = indexedDB; w.IDBKeyRange = IDBKeyRange;
      Object.defineProperty(w, 'crypto', { value: globalThis.crypto }); w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder;
      // file bytes must be the page's own ArrayBuffer (the Excel reader checks "instanceof ArrayBuffer")
      const own = b => { const o = new w.ArrayBuffer(b.byteLength); new w.Uint8Array(o).set(new Uint8Array(b)); return o; };
      w.Blob = class extends Blob { async arrayBuffer() { return own(await super.arrayBuffer()); } };
      w.File = class extends File { async arrayBuffer() { return own(await super.arrayBuffer()); } }; w.FormData = FormData; w.Response = Response; w.Headers = Headers; w.structuredClone = structuredClone;
      w.matchMedia = () => ({ matches: false, addEventListener() { }, removeEventListener() { }, addListener() { } });
      w.ResizeObserver = w.IntersectionObserver = class { observe() { } disconnect() { } unobserve() { } };
      w.scrollTo = () => { }; w.print = () => { }; w.open = () => null; w.alert = w.confirm = w.prompt = () => null;
      w.AD_NIGHT = true; if (FAKE) w.__fake = fakeDrive(FAKE);
      // READ ONLY: only GET requests to Google Drive leave this page; nothing is written anywhere
      w.fetch = async (u, o = {}) => { const url = String(u && u.url || u), m = String(o.method || 'GET').toUpperCase();
        if (m === 'GET' && /^https:\/\/www\.googleapis\.com\/drive\/v3\/files/.test(url) && !FAKE) return nodeFetch(url, o);
        throw new Error('night audit: blocked ' + m + ' ' + url.slice(0, 60)); };
    } });
  const w = dom.window;
  // wait until the tool has started
  const ready = () => { try { return w.eval("typeof K !== 'undefined' && !!K.acc && typeof driveSync === 'function'"); } catch (e) { return false; } };
  for (let i = 0; i < 300 && !ready(); i++) await new Promise(r => setTimeout(r, 100));
  await new Promise(r => setTimeout(r, 800));
  if (!ready()) throw new Error('the tool did not start: ' + errors.slice(0, 3).join(' | '));
  const kept = []; await keepLoad(l => kept.push(l));
  const R = await w.eval(`(async (state, fake, token, kept, readMs) => {
    const inner = v => v && typeof v === 'object' && !Array.isArray(v) && 'data' in v && Object.keys(v).length <= 4 ? v.data : v;
    Object.keys(state || {}).forEach(k => { if (k in K) K[k] = inner(state[k]); });
    if (!K.acc) K.acc = []; K.prefs = K.prefs || {}; K.prefs.viewAs = 'Owner';
    GW.token = token; GW.exp = Date.now() + 3600e3; GW.email = 'aemporio6@gmail.com';
    if (fake) K.prefs.driveRoots = [{ id: 'FAKEROOT', name: 'Golden' }];
    // read only: the tool may list and download, never create, move or change
    const base = fake ? window.__fake : GDRIVE;
    DRV.mcp = { listTools: async () => ({ fileArgs: false, servers: [] }), callTool: (s, tool, i) => tool === 'search_files' ? base.callTool(s, tool, i).then(r => { const P = r && (r.structuredContent || r.payload); if (P && P.files) { const keep = P.files.filter(f => !/^image[/]|[/]pdf$/.test(f.mimeType || '')); window.__skipped = (window.__skipped || 0) + P.files.length - keep.length; P.files = keep; } return r; }) : /^(get_file_metadata|download_file_content)$/.test(tool) ? base.callTool(s, tool, i) : Promise.reject(Object.assign(new Error('night audit is read only'), { code: 'read_only' })) };
    archiveOld = async () => 0; driveArchive = async () => ''; syncPush = () => { }; srvMirror = async () => { }; helperCall = async () => null;
    invalidate();
    DB.tx = async () => undefined; // nothing has to be stored in the page: that kept every file twice in memory
    DRV.seen = {}; let known = 0;
    // where a file belongs depends on the list of accounts and the learned layouts: when these changed, everything is read again
    const sig = () => JSON.stringify([READ_VER, K.acc.map(a => [a.id, a.name, a.seller, a.aliases, a.code]).sort((x, y) => String(x[0]).localeCompare(String(y[0]))), K.prefs.maps || {}]), sig0 = sig(); let same = false;
    kept.splice(0).forEach((l, i) => { try { const o = JSON.parse(l); if (!i) { same = o.sig === sig0; return; } if (!same || !o.f || !o.f.driveId || drvNever(o.f.driveId) || o.f.parts.some(p => p.acct && p.acct !== '*' && !acctById(p.acct))) return; o.f.parts.forEach(p => { p._file = o.f; }); FILES.push(o.f); DRV.seen[o.f.driveId] = o.m; known++; } catch (e) { } }); FILES.forEach(f => f.parts.forEach(p => { try { pickUse(f, p); } catch (e) { } })); /* choices made in the tool since then */ invalidate();
    DRV.cut = false; const late = setTimeout(() => { DRV.stop = true; }, readMs); await driveSync(true); clearTimeout(late); DRV.stop = false; const cut = !!DRV.cut;
    const extraIds = new Set((K.prefs.nightFiles || []).map(x => x.id)); if (!cut && !DRV.err && DRV.listed) for (let i = FILES.length - 1; i >= 0; i--) { const f = FILES[i]; if (f.driveId && !DRV.listed.has(f.driveId) && !extraIds.has(f.driveId)) FILES.splice(i, 1); } invalidate();
    window.__keep = function* () { yield JSON.stringify({ sig: sig() }); for (const f of FILES) if (f.driveId) yield JSON.stringify({ m: (DRV.seen || {})[f.driveId] || f.driveModified || '', f }, (k, v) => k === '_file' ? undefined : v); };
    if (cut) return { cut: true, n: DRV.n, total: DRV.total, known };
    try { if (typeof ocrFromCache === 'function') window.__ocr = ocrFromCache(); } catch (e) { } // pictures / PDFs already read on a device
    // files picked one by one (not in a watched folder), from the tool's list
    let extra = 0, extraErr = 0; const have = new Set(FILES.map(f => f.driveId).filter(Boolean));
    for (const it of (K.prefs.nightFiles || [])) { if (have.has(it.id)) continue;
      try { const meta = pay(await DRV.mcp.callTool(GD, 'get_file_metadata', { fileId: it.id, excludeContentSnippets: true })); if (!meta || !meta.id) { extraErr++; continue; }
        if (/^image[/]|[/]pdf$/.test(meta.mimeType || '')) { window.__skipped = (window.__skipped || 0) + 1; continue; }
        const ex = GEXPORT[meta.mimeType]; if (meta.mimeType && meta.mimeType.startsWith('application/vnd.google-apps.') && !ex) continue;
        const r = await DRV.mcp.callTool(GD, 'download_file_content', ex ? { fileId: it.id, exportMimeType: ex[0] } : { fileId: it.id }); const b64 = findB64(pay(r)) || findB64(r); if (!b64) { extraErr++; continue; }
        const res = await intake(new File([b64ToBytes(b64)], it.name, { type: (ex && ex[0]) || meta.mimeType || '' }), it.hint || {}, it.path || ''); if (res && res.rec) { res.rec.driveId = it.id; if (DRV.seen) DRV.seen[it.id] = meta.modifiedTime; extra++; have.add(it.id); }
      } catch (e) { extraErr++; logErr(e, 'drive file ' + it.name); } }
    // the accounts and months you chose by hand
    const byId = new Map((K.prefs.nightFiles || []).map(x => [x.id, x])); let picks = 0;
    FILES.forEach(f => { const it = byId.get(f.driveId); if (!it || !it.pick || !it.pick.length) return; f.parts.forEach(p => { const c = it.pick.find(q => q.sheet === (p.sheet || '') && q.kind === p.kind && (!q.month || !p.month || q.month === p.month)) || it.pick.find(q => q.sheet === (p.sheet || '') && q.kind === p.kind); if (c && p.acct !== c.acct) { p.acct = c.acct; if (c.month) p.month = c.month; p.waiting = false; p.placedBy = 'your choice'; picks++; } }); });
    window.__extra = { extra, extraErr, picks };
    invalidate();
    const keys = grpKeys(), today = new Date().toISOString().slice(0, 10);
    const rows = keys.map(k => { const [id, m] = k.split('|'), a = acctById(id); let W = null, s = {}, G = null, P = null; try { W = wsWater(k); s = wsStat(k); G = ledger(k); P = proof4(k); } catch (e) { }
      const A = getAudit(id, m), lk = K.locks[k];
      return { k, acct: a ? a.name : id, month: m, sales: W ? W.gross : 0, profit: A && A.profit || 0, bad: s.bad || 0, warn: s.warn || 0, lock: !!lk, changedAfterLock: !!(lk && A && Math.abs((A.profit || 0) - (lk.profit || 0)) > 1), ledgerOk: G ? G.ok : null, proven: P ? P.all : null, orders: P ? P.n : null, pastClose: !lk && typeof mcCutDate === 'function' && today > mcCutDate(m) };
    });
    let F = []; try { F = fraudChecks().map(f => ({ s: f.s, t: f.t, id: f.id, where: f.list.map(x => x.acct + ' ' + x.month).slice(0, 4), money: f.money || 0 })); } catch (e) { }
    const parts = activeParts(), unplaced = parts.filter(p => p.waiting || (!p.acct && ['ebay_txn', 'ebay_orders', 'mkt_orders', 'market_sales', 'va_sheet'].includes(p.kind))).length;
    const sheets = []; try { if (typeof hbKeys === 'function') for (const k of hbKeys()) try { const s = hbSheet(k.key); sheets.push({ acct: s.acct, month: s.month, fp: s.fp, app: s.app, profit: s.profit, sales: s.sales, state: s.state, final: false, locked: s.locked, info: s.info }); } catch (e) { logErr(e, 'night hisab ' + k.key); } } catch (e) { logErr(e, 'night hisab'); }
    let runText = []; try { if (typeof mrLines === 'function') runText = mrLines(); } catch (e) { logErr(e, 'night month run'); }
    return { runText, sheets, known, accList: fake ? K.acc : undefined, fileList: FILES.map(f => ({ name: f.name, parts: f.parts.map(p => [p.kind, p.acct || '', p.month || '', p.count || (p.rows || p.lines || p.orders || []).length, p.label || ''].join(':')) })), files: FILES.length, images: window.__skipped || 0, picked: window.__extra || null, unplaced, rows, checks: F, toolErrors: K.errors.slice(0, 10).map(e => (e.where || '') + ': ' + String(e.m).split('\\n')[0].slice(0, 200)), board: (typeof morningBoard === 'function' ? morningBoard() : []) };
  })`)(job.state, !!FAKE, job.token, kept, READ_MS);
  try { await keepSave(w.__keep); } catch (e) { log('could not keep the files for the next run: ' + e.message); }
  if (R.cut) { log(`${R.known} files known, ${R.n - 1} of ${R.total} new ones read; the next run goes on from here`); if (OUT) fs.writeFileSync(OUT, JSON.stringify(R)); w.close(); return R; }
  // the second, independent sum of every month: the server compares it with what the tool sent, to the penny
  const sheets = R.sheets || []; delete R.sheets; if (!LOCAL) for (let i = 0; i < sheets.length; i += 60) try { await api(S, '/hisab', { method: 'POST', body: JSON.stringify({ sheets: sheets.slice(i, i + 60) }) }); } catch (e) { log('hisab book: ' + e.message); } if (OUT) R.sheets = sheets;
  const latest = {}; R.rows.forEach(r => { const a = r.k.split('|')[0]; if (!latest[a] || latest[a].month < r.month) latest[a] = r; });
  const res = Object.assign({ ok: true, at: new Date().toISOString(), seconds: Math.round((Date.now() - T0) / 1000), app: w.eval('APPV'), accounts: Object.keys(latest).length,
    mistakes: R.rows.reduce((t, r) => t + r.bad, 0), latest: Object.values(latest).sort((x, y) => x.acct.localeCompare(y.acct)), ledgerAllOk: R.rows.every(r => r.ledgerOk !== false) }, R, { pageErrors: errors.slice(0, 10) });
  const driveErr = (R.toolErrors || []).find(e => /^drive (sync|file)/.test(e)); if (!R.files && driveErr) { res.ok = false; res.why = 'Google Drive could not be read: ' + driveErr.replace(/^drive sync: (Error: )?/, ''); }
  if (!LOCAL) await api(S, '/night/result', { method: 'POST', body: JSON.stringify(res) });
  if (OUT) fs.writeFileSync(OUT, JSON.stringify(res, null, 1));
  log(`night audit: ${res.files} files, ${res.rows.length} account-months, ${res.mistakes} mistakes, ${res.checks.length} cross-account points, ${res.seconds}s`);
  w.close(); return res;
}
module.exports = { run };
if (require.main === module) {
  const stop = setTimeout(async () => { console.error('night audit: stopped after the time limit'); try { if (!LOCAL) await api(settings(), '/night/result', { method: 'POST', body: JSON.stringify({ ok: false, at: new Date().toISOString(), why: `it was not finished after ${Math.round(LIMIT_MS / 60e3)} minutes` }) }); } catch (x) { } process.exit(2); }, LIMIT_MS); stop.unref();
  if (FAKE) globalThis.__fakeDriveDir = FAKE;
  // one run at a time (the 15-minute job may start while a run is still going)
  const LOCK = path.join(os.homedir(), 'audit_desk', 'night.running');
  if (!LOCAL) { try { const st = fs.statSync(LOCK); if (Date.now() - st.mtimeMs < 40 * 60e3) process.exit(0); } catch (e) { } try { fs.writeFileSync(LOCK, String(process.pid)); } catch (e) { } process.on('exit', () => { try { fs.unlinkSync(LOCK); } catch (e) { } }); }
  run().then(() => process.exit(0)).catch(async e => { console.error('night audit failed:', e && e.stack || e); try { if (!LOCAL) await api(settings(), '/night/result', { method: 'POST', body: JSON.stringify({ ok: false, at: new Date().toISOString(), why: String(e && e.message || e).slice(0, 300) }) }); } catch (x) { } process.exit(1); });
}
