// the Settings card talks to a real copy of the API (PHP server + SQLite + fake Google check)
const { chromium } = require('playwright'); const { spawn, execSync } = require('child_process'); const fs = require('fs'); const http = require('http'); const path = require('path');
const root = path.join(__dirname, '..'), T = fs.mkdtempSync(path.join(require('os').tmpdir(), 'adsrv'));
const PORT = 8830 + Math.floor(Math.random() * 60);
fs.writeFileSync(T + '/config.php', `<?php return ['dsn'=>'sqlite:${T}/ad.db','owners'=>['aemporio6@gmail.com'],'google_client_id'=>'','google_tokeninfo'=>fn($t)=>$t==='good'?['email'=>'aemporio6@gmail.com']:null,'mo_http'=>fn($m,$u,$k,$b)=>str_ends_with($u,'/ping')?['code'=>404,'json'=>null,'error'=>'']:['code'=>200,'json'=>['ok'=>true,'data'=>['orders'=>[1]]],'error'=>''],'backup_dir'=>'${T}/backups'];`);
execSync(`AD_CONFIG=${T}/config.php php ${root}/api/index.php install`);
const php = spawn('php', ['-S', '127.0.0.1:' + PORT, '-t', root], { env: Object.assign({}, process.env, { AD_CONFIG: T + '/config.php' }) }); 
(async () => { await new Promise(r => setTimeout(r, 800)); const b = await chromium.launch(); const p = await b.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route('https://**', r => r.abort());
  // a small fake Google Drive for the backup folder
  const drive = { files: {}, n: 0 };
  await p.route('https://www.googleapis.com/**', async route => { const q = route.request(), u = new URL(q.url()), m = q.method();
    const send = o => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(o) });
    if (u.pathname === '/drive/v3/files' && m === 'GET') { const s = u.searchParams.get('q') || ''; if (/mimeType = 'application\/vnd.google-apps.folder'/.test(s)) return send({ files: Object.values(drive.files).filter(f => f.folder && !f.trashed) });
      return send({ files: Object.values(drive.files).filter(f => !f.folder && !f.trashed) }); }
    if (u.pathname === '/drive/v3/files' && m === 'POST') { const id = 'F' + (++drive.n); drive.files[id] = { id, folder: true }; return send({ id }); }
    if (u.pathname === '/upload/drive/v3/files' && m === 'POST') { const body = q.postDataBuffer().toString('latin1'); const meta = JSON.parse(body.slice(body.indexOf('{'), body.indexOf('}\r\n--') + 1)); const id = 'B' + (++drive.n); drive.files[id] = Object.assign({ id, size: body.length }, meta); return send({ id }); }
    if (/^\/drive\/v3\/files\/[^/]+$/.test(u.pathname) && m === 'PATCH') { const id = u.pathname.split('/').pop(); if (drive.files[id]) drive.files[id].trashed = true; return send({ id }); }
    return route.fulfill({ status: 404, body: '{}' }); }); await p.goto('http://127.0.0.1:' + PORT + '/index.html'); await p.waitForTimeout(1500);
  const r = await p.evaluate(async () => { const w = ms => new Promise(r => setTimeout(r, ms)); const out = {};
    SRV.base = '/api';
    GW.token = 'good'; GW.exp = Date.now() + 1e7; GW.email = 'aemporio6@gmail.com';
    const store = { acc: K.acc, locks: { 'a|2026-11': {} }, prefs: {} }; GWDB.readOnly = async () => JSON.parse(JSON.stringify(store));
    await srvStart(); if (!SRV.last) { out.err = SRV.err; return out; } out.up = SRV.up; out.first = SRV.last && SRV.last.version; out.check = SRV.last && SRV.last.check;
    go('settings'); await w(200); out.card = !!document.querySelector('#srvCard');
    store.acc = store.acc.concat([{ id: 'x', name: 'X' }]); await srvMirror('test'); out.second = SRV.last.version;
    await ACT.srvHist(); out.hist = SRV.hist.length; await ACT.srvRestore({ dataset: { v: '1' } }); out.restored = SRV.hist[0].note;
    await ACT.srvKeys(); document.querySelector('#srvKeyName').value = 'MoreOrderz'; await ACT.srvKeyNew(); out.key = (SRV.ui.newKey || '').slice(0, 4); out.keyShown = /adk_/.test(document.querySelector('#srvCard').innerText);
    await ACT.srvKeyOff({ dataset: { id: String(SRV.keys[0].id) } }); out.keyOff = SRV.keys[0].active;
    await ACT.srvMo(); document.querySelector('#moKey').value = 'k123'; await ACT.moSave(); out.moSaved = SRV.mo.has_key;
    await ACT.moTest(); out.moTest = SRV.ui.mo; await ACT.moBring(); out.prev = SRV.ui.mo.slice(0, 20); await ACT.moBring(); out.brought = SRV.ui.mo;
    await ACT.bkLoad(); out.bkCard = !!document.querySelector('#bkCard');
    await ACT.bkNow(); out.bkMsg = SRV.bkUi.msg; out.bkN = SRV.bk.backups.length;
    await ACT.bkDrive(); out.bkDrive = SRV.bkUi.msg;
    document.querySelector('#bkPick').value = '2099-01-01'; ACT.bkFind(); await w(100); out.found = (document.querySelector('#bkCard').innerText.match(/Nearest backup on or before 2099-01-01: (\S+)/) || [])[1];
    const d = SRV.bk.backups[0].date; let written = null; GWDB.writeAll = async a => { written = a; };
    await ACT.bkBack({ dataset: { d } }); out.backAsk = /Press “Bring back”/.test(SRV.bkUi.msg); out.notYet = written === null;
    await ACT.bkBack({ dataset: { d } }); out.backDone = !!(written && written.acc);
    go('settings'); await w(150); out.team = !!document.querySelector('#teamCard'); await ACT.tmLoad(); document.querySelector('#tmEmail').value = 'waqas@example.com'; document.querySelector('#tmRole').value = 'va'; await ACT.tmAdd(); out.teamAdded = /waqas@example.com/.test(document.querySelector('#teamCard').innerText);
    await ACT.tmOff({ dataset: { e: 'waqas@example.com' } }); out.teamOff = SRV.team.users.some(u => u.email === 'waqas@example.com' && +u.active === 0);
    logErr(new Error('test boom 42'), 'glass'); await errFlush(); await ACT.errLoad(); out.errs = (SRV.errs || []).some(x => /test boom/.test(x.msg)) && /Errors inside the tool/.test(document.querySelector('#teamCard').innerText);
    out.manifest = !!document.querySelector('link[rel="manifest"]');
    await ACT.nightLoad(); out.night = !!document.querySelector('#nightCard') && /No night audit yet/.test(document.querySelector('#nightCard').innerText);
    await ACT.acLoad(); out.access = /Last 24 hours/.test(document.querySelector('#teamCard').innerText) && SRV.acc.last.length > 5;
    go('settings'); await w(150); out.morning = !!document.querySelector('#morningCard'); out.board = Array.isArray(morningBoard());
    out.errors = K.errors.filter(e => /server/.test(e.where)).map(e => e.m);
    return out; });
  let F = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) F++; };
  ok(r.up && r.first === 1 && r.check === 'Counts equal', 'first copy to the server, counts equal ' + JSON.stringify(r).slice(0, 80));
  ok(r.card, 'Settings shows Server & connections'); ok(r.second === 2 && r.hist === 2, 'every save is a new kept version');
  ok(r.restored === 'brought back version 1', 'an old version can be brought back'); ok(r.key === 'adk_' && r.keyShown, 'API key made and shown once');
  ok(r.keyOff === 0, 'key can be switched off'); ok(r.moSaved, 'MoreOrderz address and key saved'); ok(/not switched on yet/.test(r.moTest || ''), 'MoreOrderz test explains the missing side');
  ok(/^MoreOrderz has/.test(r.prev || '') && /nothing replaced/.test(r.brought || ''), 'bring shows numbers first, then keeps data apart');
  ok(r.bkCard && /made and checked/.test(r.bkMsg || '') && r.bkN === 1, 'backup made, checked and listed ' + (r.bkMsg || ''));
  ok(/Google Drive now has 1 backup /.test(r.bkDrive || '') && drive.n >= 2 && Object.values(drive.files).some(f => f.appProperties && f.appProperties.adBackup === '1' && !f.trashed), 'backup copied into the Drive folder');
  ok(!!r.found, 'a day can be found with the date box (' + r.found + ')');
  ok(r.backAsk && r.notYet && r.backDone, 'bring back shows the numbers first, then writes the day back');
  ok(r.team && r.teamAdded && r.teamOff && r.access, 'team on the server: add, switch off, access log shown');
  ok(r.errs, 'errors inside the tool reach the server and show in Settings'); ok(r.manifest, 'app manifest linked (install on the phone)'); ok(r.night, 'Settings shows the night audit card');
  ok(r.morning && r.board, 'Settings shows what works while the tool is closed; the morning board is built');
  ok(!r.errors.length && !errs.length, 'no errors ' + r.errors.concat(errs).join(' | '));
  console.log(F ? F + ' FAILED' : 'ALL SERVER-UI TESTS PASS'); process.exitCode = F ? 1 : 0;
  await b.close(); php.kill(); fs.rmSync(T, { recursive: true, force: true }); })();
