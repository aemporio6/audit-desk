// Audit page (the main screen): clean start, many links, Drive picks kept across folders, live list of what happens,
// results per account with month chips and tiles that open, shares editable, marketplace order sheet (OnBuy) checked row by row,
// background Drive reads never leak into the audit, Start a new audit clears it.
const { chromium } = require('playwright'); const fs = require('fs'); const http = require('http'); const path = require('path');
const root = path.join(__dirname, '..');
const dir = path.join(__dirname, 'golden'), dataDir = path.join(dir, 'data');
const mime = f => /\.csv$/i.test(f) ? 'text/csv' : /\.xlsx$/i.test(f) ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : /\.(jpe?g)$/i.test(f) ? 'image/jpeg' : /\.png$/i.test(f) ? 'image/png' : /\.pdf$/i.test(f) ? 'application/pdf' : 'text/plain';
const files = fs.readdirSync(dataDir).filter(f => fs.statSync(path.join(dataDir, f)).isFile()).map((f, i) => ['G0FILEgoldenXXXXXXXXXXXXXXXXXXXX_' + i, f.replace(/\.[^.]+$/, ''), mime(f), fs.readFileSync(path.join(dataDir, f)).toString('base64'), 'SUB']);
// a small OnBuy order sheet with the same layout as the real ones: totals row, group header, column header (made up numbers)
const onbuy = [
  ',,,,,,,,,,75.00,,,,9.00,75.00,63.00,9.99,,',
  'Date ,Order No,,Sourcing Details,,,,,,,,,Selling Details / Profit,,,,,,,ROI %,Status',
  ',,,Source Order No.,Source Order Date,Tracking ,Courier Name,Sourcing Link,VAT Compulsory ,Company Name,Source Price ,,Onbuy Selling Link,Qty,Onbuy Fee,Selling Price,Total Cost,Net Profit,,,',
  '1st Mar 2026,TAAA001,,202-111,2nd Mar 2026,UK1,Evri,,,,10.00,,,1,2.00,20.00,12.00,8.00,,,Delivered',
  '2nd Mar 2026,TAAA002,,202-222,3rd Mar 2026,UK2,Evri,,,,30.00,,,1,3.00,25.00,33.00,-8.00,,,Delivered',
  '3rd Mar 2026,TAAA003,,,4th Mar 2026,UK3,Evri,,,,5.00,,,1,1.00,10.00,6.00,5.00,,,Delivered',
  '4th Mar 2026,TAAA001,,202-111,5th Mar 2026,UK1,Evri,,,,10.00,,,1,2.00,20.00,12.00,8.00,,,Delivered',
  '5th Mar 2026,TAAA005,,3070000000000001,6th Mar 2026,REFUNDED,Evri,,,,,,,1,,,0,0,,,Delivered'].join('\n');
const mt = { '.js': 'text/javascript', '.html': 'text/html', '.json': 'application/json', '.wasm': 'application/wasm' };
const port = 8800 + Math.floor(Math.random() * 9);
const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html'; try { const b = fs.readFileSync(path.join(root, u)); r.setHeader('Content-Type', mt[path.extname(u)] || 'application/octet-stream'); r.end(b); } catch (e) { r.statusCode = 404; r.end(); } }).listen(port);
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.error('FAIL', m); } else console.log('PASS', m); };
(async () => {
  const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1100, height: 1400 } }); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.route('https://**', r => r.abort()); await pg.goto(`http://127.0.0.1:${port}/`); await pg.waitForTimeout(1500);
  await pg.evaluate(([data]) => {
    const FOLDER = 'GOLDENfolderGOLDENfolder01', OTHER = 'OTHERfolderOTHERfolder0001';
    DRV.mcp = { callTool: async (_, tool, input) => {
      if (tool === 'get_file_metadata') { const id = input.fileId; if (id === FOLDER || id === OTHER) return { structuredContent: { id, title: id === FOLDER ? 'Golden' : 'Other', mimeType: 'application/vnd.google-apps.folder' } }; const d = data.find(x => x[0] === id); return { structuredContent: d ? { id, title: d[1], mimeType: d[2], modifiedTime: '2026-11-14T13:42:00Z' } : {} }; }
      if (tool === 'search_files') { const pid = (String(input.query).match(/'([^']+)'\s+in\s+parents|parentId\s*=\s*'([^']+)'/) || []).slice(1).find(Boolean);
        if (pid === 'root') return { structuredContent: { files: [{ id: FOLDER, title: 'Golden', mimeType: 'application/vnd.google-apps.folder' }, { id: OTHER, title: 'Other', mimeType: 'application/vnd.google-apps.folder' }] } };
        if (pid === FOLDER) return { structuredContent: { files: data.map(d => ({ id: d[0], title: d[1], mimeType: d[2], modifiedTime: '2026-11-14T13:42:00Z' })) } };
        return { structuredContent: { files: [] } }; }
      if (tool === 'download_file_content') return { structuredContent: { content: data.find(d => d[0] === input.fileId)[3] } };
      return {};
    } };
    GW.token = 'x'; GW.exp = Date.now() + 1e7;
  }, [files]);
  const r = await pg.evaluate(async ([csv, ids]) => {
    const w = ms => new Promise(r => setTimeout(r, ms)), q = s => document.querySelector(s), qa = s => [...document.querySelectorAll(s)], out = {};
    S.f = { acct: ['nothing'] }; go('home'); await w(300);
    out.view = S.view; out.empty = !q('.wsacard') && !!q('#wsLinks'); out.focus = document.body.classList.contains('wsfocus'); out.fbarHidden = !q('.fbar') || getComputedStyle(q('.fbar')).display === 'none'; out.menuAudit = !!qa('#rail [data-go="home"]').find(x => /Audit/.test(x.textContent)) && !!q('#rail [data-go="dash"]');
    // Drive picks kept while moving between folders
    ACT.wsMode({ dataset: { m: 'drive' } }); for (let i = 0; i < 20 && !qa('.wsrow').length; i++) await w(100);
    out.rootRows = qa('.wsrow').length;
    ACT.wsIn({ dataset: { id: 'GOLDENfolderGOLDENfolder01', t: 'Golden' } }); for (let i = 0; i < 20 && qa('.wsrow').length < 3; i++) await w(100);
    out.listed = qa('.wsrow').length; const cb = qa('[data-act="wsSel"]').slice(0, 2); cb.forEach(c => { c.checked = true; ACT.wsSel(c); });
    ACT.wsCrumb({ dataset: { i: 0 } }); await w(200); ACT.wsTab({ dataset: { t: 'mine' } }); for (let i = 0; i < 20 && !qa('.wsrow').length; i++) await w(100);
    out.kept = Object.keys(WS.br.sel).length; out.basket = qa('.wschip').length;
    ACT.wsSelClear(); ACT.wsMode({ dataset: { m: 'link' } }); await w(100);
    // many links at once: the folder + one file again (must not double count)
    // one folder link opens that folder in the browser
    q('#wsLinks').value = 'https://drive.google.com/drive/folders/GOLDENfolderGOLDENfolder01'; await ACT.wsLinksGo(); for (let i = 0; i < 20 && qa('.wsrow').length < 3; i++) await w(100);
    out.oneLink = WS.mode === 'drive' && WS.br.stack.length === 1 && qa('.wsrow').length;
    // several links: listed under "Your links"; files ticked at once; open the folder, tick all, read the chosen ones
    q('#wsLinks').value = 'https://drive.google.com/drive/folders/GOLDENfolderGOLDENfolder01\nhttps://drive.google.com/file/d/' + ids[0] + '/view'; await ACT.wsLinksGo(); await w(300);
    out.linksList = WS.br.tab === 'links' && !WS.br.stack.length && qa('.wsrow').length === 2 && Object.keys(WS.br.sel).length === 1;
    ACT.wsIn({ dataset: { id: 'GOLDENfolderGOLDENfolder01', t: 'Golden' } }); for (let i = 0; i < 20 && qa('.wsrow').length < 3; i++) await w(100); ACT.wsSelAll(); await w(100);
    out.crumbBack = !!q('[data-act="wsTab"][data-t="links"]');
    await ACT.wsReadSel(); await w(500);
    out.log = WS.log.map(x => x.st + ':' + x.name).slice(0, 20); out.logDone = WS.log.filter(x => x.st === 'done').length; out.liveShown = !!q('#wsLive');
    { const k0 = wsKeys().find(k => getAudit(...k.split('|')).kind === 'ebay'), [gid, gm] = k0.split('|'), G = acctById(gid), A0 = getAudit(gid, gm), o = A0.orders.find(x => x.date && x.qty > 0 && x.cost == null);
      if (o) { const keepVa = G.va; G.va = 'Test VA'; K.acc.push({ id: 'zshop2', name: 'Shop Two', Platform: 'eBay', aliases: [], va: 'test va', cf: {} });
        const rec = { id: 'vatest', name: 'VA sheet of Test VA.csv', parts: [{ kind: 'va_sheet', acct: 'zshop2', sheet: 'Sheet1', rows: [{ order: o.order, cost: 1234, ae: '' }] }], status: 'ok', added: '2026-12-17' }; FILES.push(rec); invalidate();
        const o2 = getAudit(gid, gm).orders.find(x => x.order === o.order); out.vaShops = !!(o2 && o2.cost === 1234 && o2.costSrc === 'VA sheet');
        G.va = 'Someone else'; invalidate(); const o3 = getAudit(gid, gm).orders.find(x => x.order === o.order); out.vaShops2 = o3 && o3.cost == null;
        FILES.splice(FILES.indexOf(rec), 1); K.acc.splice(K.acc.findIndex(x => x.id === 'zshop2'), 1); G.va = keepVa; invalidate(); } else out.vaShops = out.vaShops2 = 'no order without cost'; }
    { const back = S.view; const g = {}; for (const v of ['home', 'accounts', 'add', 'settings', 'group', 'issues']) { go(v); await w(150); g[v] = !!q('.gline .ib') && q('.gline').innerText.length > 30; }
      out.guideAll = Object.values(g).every(Boolean); out.guideWhich = JSON.stringify(g); go('home'); await w(150); q('.gline .ib').click(); await w(120); out.guidePop = /What it is/i.test(q('#layer').innerText) && /How to use it/i.test(q('#layer').innerText); closeLayer();
      out.secIcon = qa('#view .ib[data-act="gSec"]').length > 0; { const bb = document.createElement('button'); bb.dataset.act = 'relock'; out.helpx = /If you do it:/.test(helpFor(bb)); } go(back); await w(150); }
    { const back = S.view; go('control'); await w(200); const t0 = q('#view').innerText; out.cr = /How to use the Control room/.test(t0) && qa('.crtabs button').length === 4 && qa('.crt button').length === 6;
      const D = crData(); out.crSum = D.C.T.bad + D.C.T.warn === D.todo.filter(x => x.type !== 'cannot').length || D.todo.length >= D.C.T.bad;
      const tabs = {}; for (const t of ['todo', 'missing', 'close', 'overview']) { ACT.crTab({ dataset: { t } }); await w(80); tabs[t] = q('#view').innerText; }
      out.crTabs = /What is wrong/.test(tabs.todo) && /Copy message/.test(tabs.missing) || /No files missing/.test(tabs.missing); out.crTabs2 = /Ready to lock/.test(tabs.close) && /Tap a box/.test(tabs.overview);
      out.crSumTxt = /Control room/.test(crSummary()) && /Mistakes:/.test(crSummary()); go(back); await w(250); }
    { const W = wsWater(wsKeys()[0]); out.ebWater = W && W.L.reduce((x, r) => x + r[2], 0) === W.profit && qa('.wsglass').length > 0; }
    out.board = morningBoard();     out.cards = qa('.wsacard').length; out.tiles = qa('.wst').length; out.next = (q('.wsnext') || {}).innerText || '';
    out.open = []; for (const t of qa('.wst.click').slice(0, 6)) { ACT.wsTile(t); await w(120); const L = q('#layer'); out.open.push(t.dataset.t + ':' + (L ? L.innerText.length : 0)); closeLayer(); }
    if (!wsKeys().length) { out.dbg = { ids: WS.ids.size, files: FILES.length, res: (S.results||[]).slice(0,4).map(o=>o.name+":"+(o.msgs&&o.msgs[0]&&o.msgs[0].m)), view: q("#view").innerText.slice(0,500) }; return out; }
    const a = acctById(wsKeys()[0].split('|')[0]); a.split = [{ how: 'pct', role: 'VA', v: 30, who: [] }]; render(); await w(150); const inp = q('[data-act="wsSplit"][data-k="v"]'); if (inp) { inp.value = '40'; ACT.wsSplit(inp); } out.split = a.split[0].v;
    // a background Drive read must not show up here
    const n0 = WS.ids.size; await intake(new File(['Transaction creation date,Net amount\n'], 'background.csv'), {}); out.leak = WS.ids.size - n0;
    // device: an OnBuy order sheet
    WS.devPick = true; await handleFiles([new File([csv], 'OnBuy Test Order Sheet.csv', { type: 'text/csv' })], {}); await w(300);
    WS.devPick = true; await handleFiles([new File([csv + '\n'], 'OnBuy Test Order Sheet copy.csv', { type: 'text/csv' })], {}); await w(300);
    const ob = K.acc.find(x => /onbuy test/i.test(x.name)); out.obAcct = ob ? ob.name + '/' + ob.Platform : null; out.copySame = ob && FILES.filter(f => /OnBuy Test Order Sheet/.test(f.name)).length === 2 && FILES.filter(f => /OnBuy Test Order Sheet/.test(f.name)).every(f => f.parts.every(p => p.acct === ob.id));
    if (ob) { const A = getAudit(ob.id, '2026-03'); out.ob = A && A.sheet ? { orders: A.sums.orders, gross: A.sums.gross, fees: A.sums.fees, cogs: A.cogs, profit: A.profit, sheet: A.sheetProfit, dup: A.C.dup.length, maths: A.C.maths.length, loss: A.C.loss.length, noSrc: A.C.noSrc.length, refunded: A.C.refunded.length, checks: A.checks.map(c => c.s + ':' + c.t.slice(0, 160)) } : null;
      WS.open[ob.id] = "2026-03"; render(); await w(150); out.obCard = !!qa('.wsacard').find(c => /OnBuy Test/.test(c.innerText)); out.obTiles = qa('.wst.click[data-k^="' + ob.id + '|"]').length;
      out.obOpen = []; for (const t of qa('.wst.click[data-k^="' + ob.id + '|"]')) { ACT.wsTile(t); await w(100); out.obOpen.push(t.dataset.t + ':' + (q('#layer') ? q('#layer').innerText.length : 0)); closeLayer(); }
      const W = wsWater(ob.id + '|2026-03'); out.water = W && W.L.reduce((x, r) => x + r[2], 0) === W.profit; out.glass = !!qa('.wsglass .wf tr.res').length && qa('.proof li').length >= 5; out.guide = !!q('.wsguide .now') && !!q('.wsdo'); out.guideFix = !!q('[data-act="wsGoFix"]');
      { const tr = q('.wsglass .wf tr[data-act="ledOpen"]'); out.ledRows = qa('.wsglass .wf tr[data-act="ledOpen"]').length; if (tr) { tr.click(); await w(150); const t = (q('#layer') || {}).innerText || ''; out.ledTap = /add up to/.test(t) && /the same as the number you tapped/.test(t) && qa('#layer .ledt tr').length > 1; closeLayer(); }
        const bt = q('.wsglass button[data-act="ledOpen"]'); if (bt) { bt.click(); await w(150); const t2 = (q('#layer') || {}).innerText || ''; out.ledAll = /they give exactly the audit/.test(t2) && /row \d+/.test(t2); const sel = q('#ledT'); sel.value = 'cost'; sel.dispatchEvent(new Event('change', { bubbles: true })); await w(100); out.ledFilter = qa('#layer .ledt tr').length > 1 && [...qa('#layer .ledt tr')].slice(1).every(x => /Cost of goods/.test(x.innerText)); closeLayer(); } }
      { const pb = q('.wsglass button[data-act="p4Open"]'); if (pb) { pb.click(); await w(150); const t = (q('#layer') || {}).innerText || ''; out.p4 = /orders have all four proofs/.test(t) && qa('#layer .p4').length >= 4; const R = proof4(pb.dataset.k); out.p4n = R.n; out.p4line = qa('.proof li').some(li => /all four proofs/.test(li.innerText)); closeLayer(); } }
      { const key = ob.id + '|2026-03', p0 = getAudit(ob.id, '2026-03').profit; K.prefs.viewAs = 'VA'; S.acct = ob.id; S.month = '2026-03';
        const add = async (dir, amt, why) => { ACT.mcAdd({ dataset: { k: key } }); await w(50); q('#mcDir').value = dir; q('#mcAmt').value = amt; q('#mcWhy').value = why; await ACT.mcSave({ dataset: { k: key } }); };
        ACT.mcAdd({ dataset: { k: key } }); q('#mcAmt').value = '10'; q('#mcWhy').value = ''; await ACT.mcSave({ dataset: { k: key } }); out.mcNeedWhy = /reason/.test(q('#mcErr').textContent); closeLayer();
        await add('-1', '12.50', 'Cash refund paid by bank'); const p1 = getAudit(ob.id, '2026-03').profit; out.mcWait = p1 === p0;
        const x = K.adj[key][0]; await ACT.mcYes({ dataset: { k: key, i: x.id } }); out.mcSelfBlocked = !x.ok; closeLayer();
        K.prefs.viewAs = 'Owner'; await ACT.mcYes({ dataset: { k: key, i: x.id } }); closeLayer(); const A2 = getAudit(ob.id, '2026-03'); out.mcCounted = A2.profit === p0 - 1250;
        const G = ledger(key), W = wsWater(key); out.mcLedger = G.ok && G.lines.some(l => l.t === 'madj' && l.amt === -1250) && W.L.reduce((a, r) => a + r[2], 0) === W.profit;
        go('home'); await w(100); out.mcBox = /Month close/.test(document.body.innerText) && !!q('[data-act="mcList"]');
        out.mcAnom = Object.values(anomalies(ob)).flat().some(x => /Past the closing day/.test(x.t));
        K.adj[key] = []; await save('adj'); invalidate(); }
      { const v1 = 'Name,Amount\nA,1\n', v2 = 'Name,Amount\nA,1\nB,2\n'; const r1 = await intake(new File([v1], 'picked test.csv'), {}, ''); r1.rec.driveId = 'PICK1'; r1.rec.added = '2026-01-01T00:00:00Z';
        const saveM = DRV.mcp, saveS = DRV.seen; DRV.seen = Object.fromEntries(FILES.filter(f => f.driveId && f.driveId !== 'PICK1').map(f => [f.driveId, 1])); let mod = '2025-12-31T00:00:00Z';
        DRV.mcp = { callTool: async (_, tool, i) => tool === 'get_file_metadata' ? { structuredContent: { id: i.fileId, title: 'picked test.csv', mimeType: 'text/csv', modifiedTime: i.fileId === 'PICK1' ? mod : '2000-01-01T00:00:00Z' } } : tool === 'download_file_content' ? { structuredContent: { content: btoa(v2) } } : {} };
        const FILES0 = FILES.filter(f => f.driveId).length; pickedRefresh.force = true; await pickedRefresh(); out.pick0 = FILES.some(f => f.driveId === 'PICK1' && f.id === r1.rec.id);
        mod = '2026-12-17T10:00:00Z'; pickedRefresh.force = true; const n = await pickedRefresh(); const nf = FILES.find(f => f.driveId === 'PICK1'); out.pick1 = n === 1 && nf && nf.id !== r1.rec.id && FILES.filter(f => f.driveId).length === FILES0; out.pickDbg = [n, !!nf, nf && nf.id === r1.rec.id, FILES.filter(f => f.driveId).length, FILES0, K.errors.slice(0,2).map(e=>e.m.slice(0,80))];
        pickedRefresh.force = true; out.pick2 = (await pickedRefresh()) === 0; out.pick3 = (await pickedRefresh()) === 0; FILES.splice(FILES.indexOf(nf), 1); DRV.mcp = saveM; DRV.seen = saveS; invalidate(); }
      { const a = await intake(new File(['Name,Amount\nX,1\n'], 'twin sheet.csv'), {}, ''); const b = await intake(new File(['Name,Amount\nX,1\nY,2\n'], 'twin sheet.csv'), {}, '');
        a.rec.driveId = 'TWIN1'; a.rec.added = '2026-12-19T12:00:00Z'; b.rec.driveId = 'TWIN1'; b.rec.added = '2026-12-19T12:05:00Z';
        await dedupeDrive(); const left = FILES.filter(f => f.driveId === 'TWIN1'); out.twins = left.length === 1 && left[0].id === b.rec.id; for (const f of left) { FILES.splice(FILES.indexOf(f), 1); await DB.del('files', f.id); } }
      { const saveM = DRV.mcp, saveS = DRV.seen, P = K.prefs, keepR = P.driveRoots, keepF = P.fixedAcc; const keepFiles = FILES.slice(); const r1 = await intake(new File(['Name,Amount\nA,1\nB,2\nC,3\n'], 'link sheet.csv'), {}, ''); r1.rec.driveId = 'LINKF1';
        P.driveRoots = [{ id: 'ROFOLDER01', name: 'Original', ro: true }, { id: 'LINKF1', name: 'link sheet.csv', ro: false }]; P.fixedAcc = true; DRV.seen = { LINKF1: '2026-12-01T00:00:00Z' };
        DRV.mcp = { callTool: async (_, tool, i) => tool === 'get_file_metadata' ? { structuredContent: i.fileId === 'ROFOLDER01' ? { id: 'ROFOLDER01', title: 'Original', mimeType: 'application/vnd.google-apps.folder' } : { id: i.fileId, title: 'link sheet.csv', mimeType: 'text/csv', modifiedTime: '2026-12-01T00:00:00Z' } } : tool === 'search_files' ? { structuredContent: { files: [] } } : {} };
        const nDrive0 = FILES.filter(f => f.driveId).length; try { await driveSync(true); } catch (e) { out.linkErr = String(e); } out.noMass = FILES.filter(f => f.driveId).length === nDrive0; out.linkKept = FILES.some(f => f.driveId === 'LINKF1') && !outsideFixed(FILES.find(f => f.driveId === 'LINKF1'));
        FILES.length = 0; keepFiles.forEach(f => FILES.push(f)); for (const f of keepFiles) await DB.put('files', f.id, f); P.driveRoots = keepR; P.fixedAcc = keepF; DRV.mcp = saveM; DRV.seen = saveS; invalidate(); }
      { out.fr0 = fraudChecks().length; const R = activeParts('mkt_orders').filter(p => p.acct === ob.id && p.month === '2026-03').flatMap(p => p.rows.filter(r => r.sale > 0)); const two = [...new Set(R.map(r => r.order))].slice(0, 2), keep = R.map(r => r.srcOrder); R.forEach(r => { if (two.includes(r.order)) r.srcOrder = '3078813912227885'; }); invalidate();
        const F = fraudChecks(); out.frDbg = JSON.stringify({ n: R.length, so: getAudit(ob.id, '2026-03').orders.slice(0, 2).map(o => o.srcOrder), F: F.map(f => f.t) }); out.fr1 = F.some(f => /supplier order number/.test(f.t) && f.list.length === 2); go('group'); S.grp.m = '2026-03'; render(); await w(100); out.frCard = /Checks across all accounts/.test(document.body.innerText) && /supplier order number is written on more than one sale/.test(document.body.innerText);
        R.forEach((r, i) => { r.srcOrder = keep[i]; }); invalidate(); }
      { const gk = grpKeys, ga = getAudit, a1 = K.acc[0].id, a2 = K.acc[1].id, fake = { kind: 'market', sheet: true, sums: {}, orders: [{ order: 'X1', gross: 500, cost: 100 }, { order: 'X2', gross: 700, cost: 100 }] };
        const rr = render; render = () => { }; grpKeys = () => [a1 + '|2026-11', a2 + '|2026-11']; getAudit = () => fake;
        try { const F1 = fraudChecks().filter(f => f.pair); out.sep1 = F1.length === 1 && F1[0].s === 'bad';
          ACT.sepOne({ dataset: { p: F1[0].pair } }); const F2 = fraudChecks().filter(f => f.pair); out.sep2 = F2[0].s === 'ok' && /separate shops/.test(F2[0].t) && !morningBoard().some(b => b.acct === 'All accounts');
          ACT.sepUndo({ dataset: { p: F1[0].pair } }); out.sep3 = fraudChecks().filter(f => f.pair)[0].s === 'bad'; ACT.sepAll(); out.sep4 = fraudChecks().filter(f => f.pair)[0].s === 'ok'; }
        finally { grpKeys = gk; getAudit = ga; render = rr; K.prefs.sepShops = {}; invalidate(); render(); } }
      out.obReport = wsSheetReport(ob, ['2026-03']).length; await ACT.relock({ dataset: { a: ob.id, m: '2026-03' } }); await w(200); out.obLock = !!K.locks[ob.id + '|2026-03'] && K.locks[ob.id + '|2026-03'].profit === 400; }
    { const f = FILES.find(x => x.name === 'OnBuy Test Order Sheet copy.csv'); const ob2 = K.acc.find(x => /onbuy test/i.test(x.name)); const to = K.acc.find(x => x.id !== ob2.id).id; await ACT.wsMoveFile({ dataset: { f: f.id, a: ob2.id }, value: to }); out.moved = f.parts.every(p => p.acct === to) && getAudit(ob2.id, '2026-03').profit === 400; }
    S.grp.m = '2026-03'; go('group'); await w(150); const G = grpModel('2026-03'); out.grp = { rows: G.rows.length, months: G.months.length, total: G.T.profit, table: !!document.querySelector('.grpt tr.grpT'), sumOk: G.T.profit === G.rows.reduce((a, r) => a + r.profit, 0) };
    go('home'); await w(100);
    out.afterReload = JSON.parse(localStorage.getItem('ad-ws') || '{}').ids.length;
    ACT.wsNew(); await w(200); out.afterNew = qa('.wsacard').length; out.logAfterNew = WS.log.length;
    go('dash'); await w(200); out.dash = S.view === 'dash' && !document.body.classList.contains('wsfocus');
    out.errors = K.errors.filter(e => !/backup|Failed to fetch/.test(e.m)).map(e => e.where + ': ' + String(e.m).slice(0, 150));
    return out; }, [onbuy, files.map(f => f[0])]);
  console.log(JSON.stringify(r));
  ok(r.view === 'home' && r.empty, 'Audit is the main screen and starts empty'); ok(r.focus && r.fbarHidden, 'filters are out of the way on the Audit screen'); ok(r.menuAudit, 'menu has Audit first and Dashboard');
  ok(r.rootRows >= 2 && r.listed >= 3, `Drive browser lists folders and files (${r.rootRows}, ${r.listed})`); ok(r.kept === 2 && r.basket === 2, `picks are kept when moving to another folder (${r.kept})`);
  ok(r.oneLink >= 3, 'one folder link opens the folder with its files ' + r.oneLink); ok(r.linksList && r.crumbBack, 'several links are listed; a file link is ticked at once; way back to Your links'); ok(r.liveShown && r.logDone >= 3, `the screen shows what happens per file (${r.logDone} done)`);
  ok(r.vaShops === true && r.vaShops2 === true, 'one VA with many shops: the cost is found in any sheet of the same VA (and not of another VA) ' + [r.vaShops, r.vaShops2]); ok(r.guideAll && r.guidePop && r.secIcon && r.helpx, 'every page has its guide line (what it is, what to fix here) with ⓘ; sections have ⓘ; buttons say what happens if you do / don\'t ' + [r.guideWhich, r.guidePop, r.secIcon, r.helpx]); ok(r.cr && r.crSum && r.crTabs && r.crTabs2 && r.crSumTxt, 'Control room: how-to, 6 numbers, 4 numbered tabs (overview, to do, files missing, close months), copy summary ' + [r.cr, r.crSum, r.crTabs, r.crTabs2, r.crSumTxt]); ok(r.cards >= 1 && r.tiles >= 6, `results per account with tiles (${r.cards} accounts, ${r.tiles} tiles)`); ok(r.next.length > 10, 'a next step is said'); ok(r.board.length >= 1 && r.board.every(b => b.acct && b.month && typeof b.profit === 'number'), 'morning message board: ' + JSON.stringify(r.board).slice(0, 120)); ok(r.ebWater, 'eBay: profit worked out step by step adds up');
  ok(r.open.length >= 4 && r.open.every(x => +x.split(':')[1] > 40), 'every tile opens its details ' + r.open.join(' '));
  ok(r.split === 40, 'a share can be changed on the tile'); ok(r.leak === 0, 'a background read does not appear in the audit');
  ok(r.copySame, 'a second copy of the same sheet goes to the same account and is counted once'); ok(r.obAcct === 'OnBuy Test/OnBuy', 'OnBuy order sheet gets its own OnBuy account ' + r.obAcct);
  const o = r.ob || {};
  ok(o.orders === 3 && o.gross === 5500 && o.fees === -600 && o.cogs === 4500 && o.profit === 400, `OnBuy money right: ${JSON.stringify(o).slice(0, 160)}`);
  ok(o.sheet === 500 && o.dup === 1 && o.maths === 1 && o.loss === 1 && o.noSrc === 1 && o.refunded === 1, 'OnBuy checks: twice-written order, wrong profit sum, loss, no supplier order, refund');
  ok((o.checks || []).some(c => /Net Profit total at the top/.test(c)), 'sheet total at the top compared with the rows');
  ok(r.obCard && r.obTiles >= 5 && r.obOpen.every(x => +x.split(':')[1] > 40), 'OnBuy tiles shown and open ' + (r.obOpen || []).join(' ')); ok(r.obReport > 500, 'OnBuy report builds'); ok(r.water, 'profit worked out step by step adds up to the profit'); ok(r.ledRows >= 4 && r.ledTap, 'tap a line of the profit → its file rows, adding up to the same number'); ok(r.ledAll && r.ledFilter, 'whole ledger opens, proves the audit numbers, filters by kind'); ok(r.p4 && r.p4n > 0 && r.p4line, 'four proofs per order (sold, paid, bought, delivered) shown'); ok(r.mcNeedWhy && r.mcWait && r.mcSelfBlocked && r.mcCounted, 'adjustment needs a reason, waits for a second person, maker cannot approve, counts after approval'); ok(r.sep1 && r.sep2 && r.sep3 && r.sep4, 'owner can mark two shops with the same order numbers as separate shops (and undo) ' + [r.sep1, r.sep2, r.sep3, r.sep4]); ok(r.pick0 && r.pick1 && r.pick2, 'a file picked one by one is read again when it changed in Drive (and only then) ' + JSON.stringify([r.pick0, r.pick1, r.pick2, r.pickDbg])); ok(r.fr0 === 0 && r.fr1 && r.frCard, 'checks across all accounts: clean data clean, one supplier order on two sales caught and shown ' + [r.fr0, r.fr1, r.frCard, r.frDbg]); ok(r.mcLedger && r.mcBox && r.mcAnom, JSON.stringify([r.mcLedger, r.mcBox, r.mcAnom]) + 'adjustment shows in the ledger and profit steps; month close box; past the closing day flagged'); ok(r.glass, 'How the profit was worked out and How sure are shown'); ok(r.guide && r.guideFix, 'the guide says what to do now (fix the mistakes)'); ok(r.obLock, 'an OnBuy month can be approved and locked');
  ok(r.afterReload >= 3, 'the audit is kept if the page is opened again'); ok(r.afterNew === 0 && r.logAfterNew === 0, 'Start a new audit clears the page'); ok(r.dash, 'Dashboard still opens'); ok(r.grp && r.grp.rows >= 1 && r.grp.table && r.grp.sumOk && r.grp.months >= 2, 'Group report: accounts of a month, totals add up ' + JSON.stringify(r.grp)); ok(r.moved, 'a file can be moved to another account');
  ok(r.twins === true, 'two copies of the same Drive sheet: only the newest stays (seen live: Vtoday sheet x4, costs counted twice)');
  ok(r.noMass === true, 'an incomplete Drive listing never takes files out of the audit (seen live: 595 files lost at once)');
  ok(r.linkKept === true, 'a file shared by link stays after a full Drive check with fixed accounts ' + [r.linkKept, r.linkErr]);
  ok(!r.errors.length && !errs.length, 'no errors ' + r.errors.concat(errs).join(' | '));
  await b.close(); srv.close(); console.log(fails ? `\n${fails} FAILED` : '\nALL AUDIT-PAGE TESTS PASS'); process.exitCode = fails ? 1 : 0;
})();
