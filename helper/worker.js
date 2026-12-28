// Audit Desk helper (Cloudflare Worker) — v5 (28-12-2026)
// 1. Keeps Google connected for the tool (/exchange, /refresh) – the client secret stays here only.
// 2. Works while the tool is closed: every hour it looks in the Drive folders you gave the tool,
//    notes new files, and emails the owner (new files arrived; on the 5th and 10th: files still missing).
// Settings (Cloudflare › Worker › Settings): GOOGLE_CLIENT_ID (text), GOOGLE_CLIENT_SECRET (secret),
//   ALLOWED_ORIGIN (text, comma separated: https://aemporio6.github.io,https://audit.moreorderz.com). Binding: KV namespace named AD. Cron trigger: 0 * * * *
// No audit data is kept here: only the folder IDs, file names seen, and the short status the tool sends.

// Cloudflare's free plan allows 50 outside requests per run. Every request is counted here and a run stops in time; what is left is done in the next hour.
// (19-12 to 28-12 the walk through a big folder used all 50, so the night pass, the backup copy and the morning e-mail after it never ran.)
const LIMIT = 44, USE = { n: 0 };
class Full extends Error { constructor() { super('request limit of this run reached – goes on in the next hour'); this.full = true; } }
async function go(u, o) { if (USE.n >= LIMIT) throw new Full(); USE.n++; return fetch(u, o); }

const J = (o, s = 200, h = {}) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json', ...h } });

function cors(env, req) {
  const o = req.headers.get('Origin') || '';
  const ok = String(env.ALLOWED_ORIGIN || '').split(',').map(x => x.trim()).filter(Boolean).includes(o); // one or more origins, comma separated
  return { ok, h: ok ? { 'Access-Control-Allow-Origin': o, 'Access-Control-Allow-Methods': 'POST, GET, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Vary': 'Origin' } : {} };
}

async function google(env, params) {
  const r = await go('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, ...params }) });
  let j = {}; try { j = await r.json(); } catch (e) { }
  return { ok: r.ok, status: r.status, j };
}

async function accessToken(env) {
  const rt = env.AD && await env.AD.get('rt'); if (!rt) return null;
  const g = await google(env, { grant_type: 'refresh_token', refresh_token: rt });
  return g.ok ? g.j.access_token : null;
}

async function drive(tok, q, fields) {
  const out = []; let page = '';
  do {
    const u = 'https://www.googleapis.com/drive/v3/files?' + new URLSearchParams({ q, fields: 'nextPageToken,' + fields, pageSize: '200', supportsAllDrives: 'true', includeItemsFromAllDrives: 'true', ...(page ? { pageToken: page } : {}) });
    const r = await go(u, { headers: { Authorization: 'Bearer ' + tok } }); if (!r.ok) throw new Error('Drive ' + r.status);
    const j = await r.json(); out.push(...(j.files || [])); page = j.nextPageToken || '';
  } while (page && out.length < 2000);
  return out;
}

// what changed in Drive since the last look: one or two small questions instead of a walk through hundreds of folders
async function changed(env, tok, folders, no) {
  const H = { headers: { Authorization: 'Bearer ' + tok } }, D = 'https://www.googleapis.com/drive/v3/';
  let page = await env.AD.get('chg');
  if (!page) { const j = await (await go(D + 'changes/startPageToken?supportsAllDrives=true', H)).json(); if (j.startPageToken) await env.AD.put('chg', j.startPageToken); return { list: [], first: true }; }
  const list = []; let next = '', g = 0;
  do {
    const r = await go(D + 'changes?' + new URLSearchParams({ pageToken: page, pageSize: '500', supportsAllDrives: 'true', includeItemsFromAllDrives: 'true', fields: 'nextPageToken,newStartPageToken,changes(fileId,removed,file(id,name,mimeType,modifiedTime,createdTime,parents,trashed))' }), H);
    if (r.status === 400 || r.status === 404 || r.status === 410) { await env.AD.put('chg', ''); return { list: [], first: true }; } // the bookmark is too old: start a new one next time
    if (!r.ok) throw new Error('Drive ' + r.status);
    const j = await r.json(); list.push(...(j.changes || [])); page = j.nextPageToken || ''; next = j.newStartPageToken || next;
  } while (page && ++g < 6);
  // which of them are inside the folders the tool reads? the way up is remembered, so a folder is asked for only once
  const tree = JSON.parse(await env.AD.get('tree') || '{}'), ok = new Map(folders.map(f => [f.id, f.name || '']));
  const up = async id => { if (!tree[id]) { const r = await go(D + `files/${id}?fields=id,name,parents&supportsAllDrives=true`, H); const j = r.ok ? await r.json() : {}; tree[id] = { n: j.name || '', p: (j.parents || [])[0] || '' }; } return tree[id]; };
  const out = [];
  try {
    for (const c of list) { const f = c.file; if (c.removed || !f || f.trashed || f.mimeType === 'application/vnd.google-apps.folder' || /^Audit Desk (data|member data|backup|app)/i.test(f.name || '')) { if (f && f.mimeType === 'application/vnd.google-apps.folder') delete tree[f.id]; continue; }
      let hit = ok.has(f.id) ? f.id : '', path = '', id = (f.parents || [])[0] || '', deep = 0;
      while (id && deep++ < 12) { if (no.has(id)) { hit = ''; break; } if (ok.has(id) && !hit) { hit = id; break; } const t = await up(id); path = t.n + '/' + path; id = t.p; }
      if (hit) out.push({ id: f.id, name: f.name, path: hit === f.id ? '' : path, folder: ok.get(hit) || hit, modified: f.modifiedTime, created: f.createdTime || '' }); }
  } finally { const k = Object.keys(tree); if (k.length > 4000) k.slice(0, k.length - 4000).forEach(x => delete tree[x]); await env.AD.put('tree', JSON.stringify(tree)); } // also kept when the limit is reached, so the next hour gets further
  if (next) await env.AD.put('chg', next);
  return { list: out };
}

function b64url(s) { return btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
async function mail(env, tok, subject, text) {
  const to = await env.AD.get('owner'); if (!to) return false;
  const raw = [`To: ${to}`, `Subject: =?UTF-8?B?${btoa(unescape(encodeURIComponent(subject)))}?=`, 'Content-Type: text/plain; charset=UTF-8', '', text].join('\r\n');
  const r = await go('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', { method: 'POST', headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: JSON.stringify({ raw: b64url(raw) }) });
  await env.AD.put('lastMail', JSON.stringify({ at: new Date().toISOString(), ok: r.ok, status: r.status, subject }));
  return r.ok;
}

// ---------- your own server (audit.moreorderz.com): backups into Drive while the tool is closed, and the morning message ----------
async function srv(env, path) { const S = JSON.parse(await env.AD.get('server') || 'null'); if (!S) return null; const r = await go(S.url + '/index.php?r=' + path, { headers: { 'X-Api-Key': S.key } }); if (!r.ok) throw new Error('server ' + r.status); return r; }
// night audit: hand the server a short Google Drive pass (about 50 minutes); the server's night job reads Drive with it, read only
async function nightPass(env, tok) { const S = JSON.parse(await env.AD.get('server') || 'null'); if (!S) return { ok: false, why: 'server not linked' };
  const r = await go(S.url + '/index.php?r=night/token', { method: 'POST', headers: { 'X-Api-Key': S.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ access_token: tok }) });
  const res = { at: new Date().toISOString(), ok: r.ok, status: r.status }; await env.AD.put('nightPass', JSON.stringify(res)); return res; }
const BK_FOLDER = 'Audit Desk – Backups';
async function backupSync(env, tok) {
  const L = ((await (await srv(env, 'backups')).json()).backups) || []; if (!L.length) return { added: 0, removed: 0 };
  const H = { Authorization: 'Bearer ' + tok };
  let fid = (await drive(tok, `name = '${BK_FOLDER}' and mimeType = 'application/vnd.google-apps.folder' and 'me' in owners and trashed = false`, 'files(id)'))[0];
  fid = fid ? fid.id : (await (await go('https://www.googleapis.com/drive/v3/files?fields=id', { method: 'POST', headers: { ...H, 'Content-Type': 'application/json' }, body: JSON.stringify({ name: BK_FOLDER, mimeType: 'application/vnd.google-apps.folder' }) })).json()).id;
  const D = await drive(tok, `'${fid}' in parents and trashed = false and appProperties has { key='adBackup' and value='1' }`, 'files(id,name,appProperties)');
  const have = {}; D.forEach(f => { const d = (f.appProperties || {}).date; if (d) have[d] = f; });
  let added = 0, removed = 0, left = 0;
  const trash = id => go(`https://www.googleapis.com/drive/v3/files/${id}`, { method: 'PATCH', headers: { ...H, 'Content-Type': 'application/json' }, body: JSON.stringify({ trashed: true }) });
  for (const b of L) { const f = have[b.date]; if (f && (f.appProperties || {}).sha256 === (b.sha256 || '')) continue; if (USE.n > LIMIT - 5) { left++; continue; } if (f) await trash(f.id);
    const blob = await (await srv(env, `backups/${b.date}/file`)).arrayBuffer(); const bd = 'adbk' + Date.now();
    const meta = { name: `Audit Desk backup ${b.date}.json.gz`, parents: [fid], appProperties: { adBackup: '1', date: b.date, sha256: b.sha256 || '' } };
    const body = new Blob([`--${bd}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${bd}\r\nContent-Type: application/gzip\r\n\r\n`, blob, `\r\n--${bd}--`]);
    const r = await go('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', { method: 'POST', headers: { ...H, 'Content-Type': `multipart/related; boundary=${bd}` }, body }); if (r.ok) added++; }
  const keep = new Set(L.map(b => b.date)); for (const f of D) { const d = (f.appProperties || {}).date; if (d && !keep.has(d) && USE.n < LIMIT - 2) { await trash(f.id); removed++; } }
  const res = { at: new Date().toISOString(), added, removed, left, inServer: L.length, newest: L[L.length - 1] }; await env.AD.put('bkSync', JSON.stringify(res)); return res;
}
const gbp = p => (p < 0 ? '-£' : '£') + (Math.abs(p || 0) / 100).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
async function morning(env, tok) {
  const st = JSON.parse(await env.AD.get('status') || 'null'), news = JSON.parse(await env.AD.get('news') || '[]'), bk = JSON.parse(await env.AD.get('bkSync') || 'null');
  let backups = null; try { backups = (await (await srv(env, 'backups')).json()).backups || []; } catch (e) { }
  let access = null; try { access = await (await srv(env, 'access')).json(); } catch (e) { }
  const day = new Date().toISOString().slice(0, 10), L = [`Good morning. Audit Desk – ${day}`, ''];
  let night = null; try { night = (await (await srv(env, 'night')).json()).night; } catch (e) { }
  const nightFresh = night && night.at && Date.now() - Date.parse(night.at) < 20 * 3600e3;
  let board = (st && st.board) || [];
  if (nightFresh && night.ok && Array.isArray(night.latest)) { board = night.latest.map(r => ({ acct: r.acct, month: r.month, profit: r.profit, bad: r.bad, warn: r.warn, lock: r.lock })); }
  if (night) L.push(nightFresh && night.ok ? `NIGHT AUDIT on the server (${night.at.slice(11, 16)} UTC): ${night.files} files read from Drive, ${(night.rows || []).length} account-months audited, ${night.mistakes} mistakes${(night.checks || []).length ? `, ${night.checks.length} points across accounts` : ''}${night.ledgerAllOk ? ', every number proven by its rows' : ''}.` : `NIGHT AUDIT: did not run last night${night.why ? ' – ' + night.why : ''}.`, '');
  if (board.length) { const bad = board.filter(b => b.bad), warn = board.filter(b => !b.bad && b.warn);
    L.push(bad.length ? `⚠ ${bad.length} account-month${bad.length > 1 ? 's have' : ' has'} mistakes` : '✓ No mistakes found in the latest months', '', 'ACCOUNTS (latest month)');
    board.forEach(b => L.push(`• ${b.acct} · ${b.month}: profit ${gbp(b.profit)} · ${b.lock ? 'locked ✓' : b.bad ? `${b.bad} mistake${b.bad > 1 ? 's' : ''}` : b.warn ? `${b.warn} to check` : 'clean, ready to approve'}`));
    L.push(''); }
  if (nightFresh && night.ok && Array.isArray(night.runText) && night.runText.length) { night.runText.slice(0, 80).forEach(t => L.push(String(t).slice(0, 300))); L.push(''); } // v5: the month run, one e-mail a day
  if (st && st.missing && st.missing.length) { L.push(`FILES STILL MISSING (${st.month})`); st.missing.slice(0, 20).forEach(m => L.push(`• ${m.acct}: ${(m.need || []).join(', ')}`)); L.push(''); }
  const fresh = news.filter(n => Date.now() - Date.parse(n.at) < 26 * 3600e3); if (fresh.length) { L.push(`NEW FILES IN DRIVE: ${fresh.length} (they are read when you open the tool)`); L.push(''); }
  if (backups) { const nw = backups[backups.length - 1]; L.push(`BACKUPS: ${backups.length} kept, newest ${nw ? nw.date : 'none'}${bk ? `, Google Drive copy checked ${bk.at.slice(0, 10)}` : ''}`); L.push(''); }
  if (access && access.ok) { L.push(access.alerts && access.alerts.length ? `⚠ SERVER ALERT: ${access.alerts.join(' · ')}` : `SERVER: no alerts (${access.fails || 0} refused sign-ins in 24 hours)`); L.push(''); }
  if (!board.length && !(st && st.missing && st.missing.length)) L.push('Open the tool once so it can send its latest numbers for this message.', '');
  L.push('Open Audit Desk: https://audit.moreorderz.com/next/');
  const bad = board.filter(b => b.bad).length;
  return mail(env, tok, bad ? `Audit Desk morning: ${bad} with mistakes` : 'Audit Desk morning: all clear', L.join('\n'));
}

// a daily job: from its hour on, tried every hour until it worked (at most `hours` long), once a day. A job that failed is never marked as done.
async function daily(env, name, start, hours, now, run) {
  const since = (now.getUTCHours() - start + 24) % 24; if (since >= hours) return null;
  const day = new Date(now.getTime() - since * 3600e3).toISOString().slice(0, 10); if (await env.AD.get(name) === day) return null;
  let r; try { r = await run(); } catch (e) { r = { ok: false, why: String(e.message || e) }; }
  if (r && r.ok) await env.AD.put(name, day); return { ok: !!(r && r.ok), why: (r && r.why) || '' };
}

async function hourly(env, now = new Date()) {
  if (!env.AD) return { ok: false, why: 'no KV' }; USE.n = 0;
  const done = async o => { await env.AD.put('lastRun', JSON.stringify({ at: new Date().toISOString(), used: USE.n, ...o })); return o; };
  const tok = await accessToken(env).catch(() => null); if (!tok) return done({ ok: false, why: 'not connected' });
  const jobs = {}, put = (k, r) => { if (r) jobs[k] = r; };
  // the fixed jobs come FIRST; the look in Drive may only use what is left
  put('night', await daily(env, 'nightDay', 20, 4, now, () => nightPass(env, tok))); // 01:00 Pakistan: pass for the night audit on the server
  put('backup', await daily(env, 'bkday', 22, 8, now, async () => { try { const r = await backupSync(env, tok); return { ok: !r.left, why: r.left ? `${r.left} left for the next hour` : '' }; } catch (e) { await env.AD.put('bkSync', JSON.stringify({ at: new Date().toISOString(), error: String(e.message || e) })); throw e; } })); // 03:00 Pakistan
  if (await env.AD.get('morningOff') !== '1') put('morning', await daily(env, 'morningDay', 3, 6, now, async () => ({ ok: await morning(env, tok), why: 'the e-mail was not taken' }))); // 08:00 Pakistan
  const d = now.getUTCDate(); if (d === 5 || d === 10) put('remind', await daily(env, 'remind', 9, 6, now, async () => { const st = JSON.parse(await env.AD.get('status') || 'null'); if (!(st && st.missing && st.missing.length)) return { ok: true };
    return { ok: await mail(env, tok, `Audit Desk: files still missing for ${st.month}`, `${st.text}\n\nAudit Desk status from ${st.at.slice(0, 10)}: ${st.summary || ''}\nhttps://audit.moreorderz.com/next/\n`) }; }));
  const folders = JSON.parse(await env.AD.get('folders') || '[]'), no = new Set(JSON.parse(await env.AD.get('foldersNo') || '[]'));
  const seen = JSON.parse(await env.AD.get('seen') || '{}'), news = JSON.parse(await env.AD.get('news') || '[]'); let fresh = [], born = [], why = '';
  if (folders.length) try { const c = await changed(env, tok, folders, no); fresh = c.list.filter(x => seen[x.id] !== x.modified); born = fresh.filter(x => !seen[x.id] && now - Date.parse(x.created || 0) < 3 * 864e5); fresh.forEach(x => { seen[x.id] = x.modified; }); } catch (e) { why = String(e.message || e); }
  if (fresh.length) { news.push(...fresh.map(x => ({ id: x.id, name: x.name, path: x.path, folder: x.folder, at: new Date().toISOString() }))); await env.AD.put('seen', JSON.stringify(seen)); await env.AD.put('news', JSON.stringify(news.slice(-300))); }
  // one e-mail for NEW files; a sheet somebody only edits does not write to you every hour
  if (born.length) await mail(env, tok, `Audit Desk: ${born.length} new file${born.length > 1 ? 's' : ''} in Drive`, `New files in your Audit Desk folders:\n\n${born.slice(0, 40).map(x => `• ${x.path}${x.name}`).join('\n')}${born.length > 40 ? '\n…' : ''}\n\nOpen Audit Desk and they are read and audited by themselves:\nhttps://audit.moreorderz.com/next/\n`).catch(() => false);
  return done({ ok: !why, why, folders: folders.length, fresh: fresh.length, jobs });
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url), c = cors(env, req);
    if (req.method === 'OPTIONS') return new Response(null, { status: c.ok ? 204 : 403, headers: c.h });
    if (req.method === 'GET' && url.pathname === '/') return new Response('Audit Desk token helper is running.', { headers: { 'Content-Type': 'text/plain' } });
    if (!c.ok) return J({ error: 'origin not allowed' }, 403);
    let b = {}; if (req.method === 'POST') { try { b = await req.json(); } catch (e) { } }
    if (url.pathname === '/exchange') {
      if (!b.code) return J({ error: 'no code' }, 400, c.h);
      const g = await google(env, { grant_type: 'authorization_code', code: b.code, redirect_uri: 'postmessage' });
      if (!g.ok) return J({ error: g.j.error || 'google refused' }, 400, c.h);
      let key = null;
      if (env.AD && g.j.refresh_token) {
        // only the first Google account that connects (the owner) is kept for the hourly checks
        let email = ''; try { const u = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: 'Bearer ' + g.j.access_token } }).then(r => r.json()); email = (u.email || '').toLowerCase(); } catch (e) { }
        const owner = await env.AD.get('owner');
        if (email && (!owner || owner === email)) {
          await env.AD.put('rt', g.j.refresh_token); await env.AD.put('owner', email); await env.AD.put('scope', g.j.scope || '');
          key = await env.AD.get('key'); if (!key) { key = [...crypto.getRandomValues(new Uint8Array(24))].map(x => x.toString(16).padStart(2, '0')).join(''); await env.AD.put('key', key); }
        }
      }
      return J({ access_token: g.j.access_token, expires_in: g.j.expires_in, refresh_token: g.j.refresh_token, scope: g.j.scope, helper_key: key }, 200, c.h);
    }
    if (url.pathname === '/refresh') {
      if (!b.refresh_token) return J({ error: 'no refresh token' }, 400, c.h);
      const g = await google(env, { grant_type: 'refresh_token', refresh_token: b.refresh_token });
      if (!g.ok) return J({ error: g.j.error || 'google refused' }, 400, c.h);
      return J({ access_token: g.j.access_token, expires_in: g.j.expires_in }, 200, c.h);
    }
    if (!env.AD) return J({ error: 'helper has no storage (KV binding AD)' }, 501, c.h);
    const key = await env.AD.get('key'); if (!key || b.key !== key) return J({ error: 'wrong key' }, 401, c.h);
    // the tool tells the helper which Drive folders to watch, and its short status (for the reminders)
    if (url.pathname === '/watch') { const f = (b.folders || []).filter(x => x && /^[A-Za-z0-9_-]{10,}$/.test(x.id)).slice(0, 50); await env.AD.put('folders', JSON.stringify(f)); await env.AD.put('foldersNo', JSON.stringify((b.never || []).map(String).filter(x => /^[A-Za-z0-9_-]{10,}$/.test(x)).slice(0, 500))); return J({ ok: true, folders: f.length }, 200, c.h); }
    if (url.pathname === '/status') { const board = (Array.isArray(b.board) ? b.board : []).slice(0, 80).map(x => ({ acct: String(x.acct || '').slice(0, 80), month: String(x.month || '').slice(0, 30), profit: Math.round(+x.profit || 0), bad: +x.bad || 0, warn: +x.warn || 0, lock: !!x.lock })); await env.AD.put('status', JSON.stringify({ at: new Date().toISOString(), month: String(b.month || ''), missing: (b.missing || []).slice(0, 100), text: String(b.text || '').slice(0, 5000), summary: String(b.summary || '').slice(0, 500), board })); if (typeof b.morning === 'boolean') await env.AD.put('morningOff', b.morning ? '0' : '1'); return J({ ok: true }, 200, c.h); }
    // the tool gives the helper a read key for your own server (backups into Drive, morning message)
    if (url.pathname === '/server') { const u = String(b.url || ''); if (!/^https:\/\/audit\.moreorderz\.com\/api$/.test(u) || !/^adk_[0-9a-f]{48}$/.test(String(b.server_key || ''))) return J({ error: 'bad server settings' }, 400, c.h); await env.AD.put('server', JSON.stringify({ url: u, key: b.server_key })); return J({ ok: true }, 200, c.h); }
    if (url.pathname === '/backup-sync') { USE.n = 0; const tok = await accessToken(env); if (!tok) return J({ error: 'not connected' }, 400, c.h); try { return J(await backupSync(env, tok), 200, c.h); } catch (e) { return J({ error: String(e.message || e) }, 500, c.h); } }
    if (url.pathname === '/night-pass') { USE.n = 0; const tok = await accessToken(env); if (!tok) return J({ error: 'not connected' }, 400, c.h); return J(await nightPass(env, tok), 200, c.h); }
    if (url.pathname === '/morning') { USE.n = 0; const tok = await accessToken(env); if (!tok) return J({ error: 'not connected' }, 400, c.h); return J({ ok: await morning(env, tok) }, 200, c.h); }
    if (url.pathname === '/news') { const n = JSON.parse(await env.AD.get('news') || '[]'); if (b.clear) await env.AD.put('news', '[]'); return J({ news: n, lastRun: JSON.parse(await env.AD.get('lastRun') || 'null'), lastMail: JSON.parse(await env.AD.get('lastMail') || 'null'), bkSync: JSON.parse(await env.AD.get('bkSync') || 'null'), version: 4, server: !!(await env.AD.get('server')), connected: !!(await env.AD.get('rt')), owner: await env.AD.get('owner') }, 200, c.h); }
    if (url.pathname === '/run') { const r = await hourly(env); return J(r, 200, c.h); }
    return J({ error: 'unknown' }, 404, c.h);
  },
  async scheduled(ev, env, ctx) { ctx.waitUntil(hourly(env)); }
};
