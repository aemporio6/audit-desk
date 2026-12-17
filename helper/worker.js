// Audit Desk helper (Cloudflare Worker) — v2
// 1. Keeps Google connected for the tool (/exchange, /refresh) – the client secret stays here only.
// 2. Works while the tool is closed: every hour it looks in the Drive folders you gave the tool,
//    notes new files, and emails the owner (new files arrived; on the 5th and 10th: files still missing).
// Settings (Cloudflare › Worker › Settings): GOOGLE_CLIENT_ID (text), GOOGLE_CLIENT_SECRET (secret),
//   ALLOWED_ORIGIN (text, comma separated: https://aemporio6.github.io,https://audit.moreorderz.com). Binding: KV namespace named AD. Cron trigger: 0 * * * *
// No audit data is kept here: only the folder IDs, file names seen, and the short status the tool sends.

const J = (o, s = 200, h = {}) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json', ...h } });

function cors(env, req) {
  const o = req.headers.get('Origin') || '';
  const ok = String(env.ALLOWED_ORIGIN || '').split(',').map(x => x.trim()).filter(Boolean).includes(o); // one or more origins, comma separated
  return { ok, h: ok ? { 'Access-Control-Allow-Origin': o, 'Access-Control-Allow-Methods': 'POST, GET, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Vary': 'Origin' } : {} };
}

async function google(env, params) {
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, ...params }) });
  let j = {}; try { j = await r.json(); } catch (e) { }
  return { ok: r.ok, status: r.status, j };
}

async function accessToken(env) {
  const rt = env.AD && await env.AD.get('rt'); if (!rt) return null;
  const g = await google(env, { grant_type: 'refresh_token', refresh_token: rt });
  return g.ok ? g.j.access_token : null;
}

async function drive(tok, q, fields = 'files(id,name,mimeType,modifiedTime,parents)') {
  const out = []; let page = '';
  do {
    const u = 'https://www.googleapis.com/drive/v3/files?' + new URLSearchParams({ q, fields: 'nextPageToken,' + fields, pageSize: '200', supportsAllDrives: 'true', includeItemsFromAllDrives: 'true', ...(page ? { pageToken: page } : {}) });
    const r = await fetch(u, { headers: { Authorization: 'Bearer ' + tok } }); if (!r.ok) throw new Error('Drive ' + r.status);
    const j = await r.json(); out.push(...(j.files || [])); page = j.nextPageToken || '';
  } while (page && out.length < 2000);
  return out;
}

// every file under a folder (sub-folders too, max 4 levels)
async function filesUnder(tok, id, depth = 0, path = '') {
  if (depth > 4) return [];
  const items = await drive(tok, `'${id}' in parents and trashed = false`);
  const out = [];
  for (const f of items) {
    if (f.mimeType === 'application/vnd.google-apps.folder') out.push(...await filesUnder(tok, f.id, depth + 1, path + f.name + '/'));
    else out.push({ id: f.id, name: f.name, path, modified: f.modifiedTime });
  }
  return out;
}

function b64url(s) { return btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
async function mail(env, tok, subject, text) {
  const to = await env.AD.get('owner'); if (!to) return false;
  const raw = [`To: ${to}`, `Subject: =?UTF-8?B?${btoa(unescape(encodeURIComponent(subject)))}?=`, 'Content-Type: text/plain; charset=UTF-8', '', text].join('\r\n');
  const r = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', { method: 'POST', headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: JSON.stringify({ raw: b64url(raw) }) });
  await env.AD.put('lastMail', JSON.stringify({ at: new Date().toISOString(), ok: r.ok, status: r.status, subject }));
  return r.ok;
}

async function hourly(env) {
  if (!env.AD) return { ok: false, why: 'no KV' };
  const tok = await accessToken(env); if (!tok) { await env.AD.put('lastRun', JSON.stringify({ at: new Date().toISOString(), ok: false, why: 'not connected' })); return { ok: false }; }
  const folders = JSON.parse(await env.AD.get('folders') || '[]');
  const seen = JSON.parse(await env.AD.get('seen') || '{}'); const first = !Object.keys(seen).length;
  const news = JSON.parse(await env.AD.get('news') || '[]'); const fresh = [];
  for (const f of folders) {
    let list = []; try { list = await filesUnder(tok, f.id); } catch (e) { continue; }
    for (const x of list) { const k = x.id + '@' + x.modified; if (!seen[x.id] || seen[x.id] !== x.modified) { if (!first) fresh.push({ ...x, folder: f.name || f.id }); seen[x.id] = x.modified; } }
  }
  if (fresh.length) { news.push(...fresh.map(x => ({ id: x.id, name: x.name, path: x.path, folder: x.folder, at: new Date().toISOString() }))); }
  await env.AD.put('seen', JSON.stringify(seen)); await env.AD.put('news', JSON.stringify(news.slice(-300)));
  if (fresh.length) await mail(env, tok, `Audit Desk: ${fresh.length} new file${fresh.length > 1 ? 's' : ''} in Drive`, `New or changed files in your Audit Desk folders:\n\n${fresh.slice(0, 40).map(x => `• ${x.path}${x.name}`).join('\n')}${fresh.length > 40 ? '\n…' : ''}\n\nOpen Audit Desk and they are read and audited by themselves:\nhttps://aemporio6.github.io/audit-desk\n`);
  // reminders on the 5th and 10th at 9:00 (UK time is close enough to UTC for this)
  const d = new Date(), day = d.getUTCDate(), hr = d.getUTCHours(), key = d.toISOString().slice(0, 10);
  if ((day === 5 || day === 10) && hr === 9 && await env.AD.get('remind') !== key) {
    const st = JSON.parse(await env.AD.get('status') || 'null');
    if (st && st.missing && st.missing.length) await mail(env, tok, `Audit Desk: files still missing for ${st.month}`, `${st.text}\n\nAudit Desk status from ${st.at.slice(0, 10)}: ${st.summary || ''}\nhttps://aemporio6.github.io/audit-desk\n`);
    await env.AD.put('remind', key);
  }
  await env.AD.put('lastRun', JSON.stringify({ at: new Date().toISOString(), ok: true, folders: folders.length, fresh: fresh.length }));
  return { ok: true, fresh: fresh.length };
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
    if (url.pathname === '/watch') { const f = (b.folders || []).filter(x => x && /^[A-Za-z0-9_-]{10,}$/.test(x.id)).slice(0, 50); await env.AD.put('folders', JSON.stringify(f)); return J({ ok: true, folders: f.length }, 200, c.h); }
    if (url.pathname === '/status') { await env.AD.put('status', JSON.stringify({ at: new Date().toISOString(), month: String(b.month || ''), missing: (b.missing || []).slice(0, 100), text: String(b.text || '').slice(0, 5000), summary: String(b.summary || '').slice(0, 500) })); return J({ ok: true }, 200, c.h); }
    if (url.pathname === '/news') { const n = JSON.parse(await env.AD.get('news') || '[]'); if (b.clear) await env.AD.put('news', '[]'); return J({ news: n, lastRun: JSON.parse(await env.AD.get('lastRun') || 'null'), lastMail: JSON.parse(await env.AD.get('lastMail') || 'null'), connected: !!(await env.AD.get('rt')), owner: await env.AD.get('owner') }, 200, c.h); }
    if (url.pathname === '/run') { const r = await hourly(env); return J(r, 200, c.h); }
    return J({ error: 'unknown' }, 404, c.h);
  },
  async scheduled(ev, env, ctx) { ctx.waitUntil(hourly(env)); }
};
