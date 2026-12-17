// Golden test: the tool must give the right answers, to the penny, on known data.
//   node test/golden.test.js                      → fake data in test/golden (made by test/golden/gen.py)
//   node test/golden.test.js /path/to/folder      → any folder with the files + expected.json (real data stays outside the repo)
// Needs Playwright. Every answer in expected.json is worked out outside the tool.
const { chromium } = require('playwright'); const fs = require('fs'); const http = require('http'); const path = require('path');
const root = path.join(__dirname, '..');
//   node test/golden.test.js folderA:folderB          → all files together (several accounts at once); each account must still be right
const DIRS = (process.argv[2] || path.join(__dirname, 'golden')).split(':').filter(Boolean);
const EXPS = DIRS.map(dir => JSON.parse(fs.readFileSync(path.join(dir, 'expected.json'), 'utf8')));
const mime = f => /\.csv$/i.test(f) ? 'text/csv' : /\.xlsx$/i.test(f) ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : /\.(jpe?g)$/i.test(f) ? 'image/jpeg' : /\.png$/i.test(f) ? 'image/png' : /\.pdf$/i.test(f) ? 'application/pdf' : 'text/plain';
const files = DIRS.flatMap((dir, k) => { const dataDir = fs.existsSync(path.join(dir, 'data')) ? path.join(dir, 'data') : dir; const extra = /golden-va\/?$/.test(dir) ? fs.readdirSync(path.join(__dirname, 'golden', 'data')).map(f => path.join(__dirname, 'golden', 'data', f)) : []; return extra.map(fp => [path.basename(fp), path.dirname(fp)]).concat(fs.readdirSync(dataDir).map(f => [f, dataDir])).filter(([f, d]) => !/^expected|\.json$|\.py$/i.test(f) && fs.statSync(path.join(d, f)).isFile()).map(([f, d], i) => ['G' + k + '_' + i, f.replace(/\.[^.]+$/, ''), mime(f), fs.readFileSync(path.join(d, f)).toString('base64'), 'SUBFOLDER' + k + 'xxxxxxxxxxxxxxxx']); }); const _unused = DIRS.flatMap((dir, k) => { const dataDir = fs.existsSync(path.join(dir, 'data')) ? path.join(dir, 'data') : dir; return fs.readdirSync(dataDir).filter(f => !/^expected|\.json$|\.py$/i.test(f) && fs.statSync(path.join(dataDir, f)).isFile()).map((f, i) => ['G' + k + '_' + i, f.replace(/\.[^.]+$/, ''), mime(f), fs.readFileSync(path.join(dataDir, f)).toString('base64'), 'SUBFOLDER' + k + 'xxxxxxxxxxxxxxxx']); });
const mt = { '.js': 'text/javascript', '.html': 'text/html', '.json': 'application/json', '.wasm': 'application/wasm' };
const port = 8790 + Math.floor(Math.random() * 9);
const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html'; try { const b = fs.readFileSync(path.join(root, u)); r.setHeader('Content-Type', mt[path.extname(u)] || 'application/octet-stream'); r.end(b); } catch (e) { r.statusCode = 404; r.end(); } }).listen(port);
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.error('FAIL', m); } else console.log('PASS', m); };
const money = c => (c < 0 ? '-' : '') + '£' + (Math.abs(c) / 100).toFixed(2);
(async () => {
  const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1100, height: 1400 } }); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.route('https://**', r => r.abort()); await pg.goto(`http://127.0.0.1:${port}/`); await pg.waitForTimeout(1500);
  await pg.evaluate(([data]) => {
    const FOLDER = 'GOLDENfolderGOLDENfolder01';
    DRV.mcp = { callTool: async (_, tool, input) => {
      if (tool === 'get_file_metadata') return { structuredContent: { id: FOLDER, title: 'Golden', mimeType: 'application/vnd.google-apps.folder' } };
      if (tool === 'search_files') { const pid = (String(input.query).match(/'([^']+)'\s+in\s+parents|parentId\s*=\s*'([^']+)'/) || []).slice(1).find(Boolean); if (!/parentId|in parents/.test(input.query)) return { structuredContent: { files: [] } }; const subs = [...new Set(data.map(d => d[4]))]; if (pid === FOLDER) return { structuredContent: { files: subs.length > 1 ? subs.map((sid, i) => ({ id: sid, title: 'Account ' + (i + 1), mimeType: 'application/vnd.google-apps.folder', modifiedTime: '2026-11-14T13:42:00Z' })) : data.map(d => ({ id: d[0], title: d[1], mimeType: d[2], modifiedTime: '2026-11-14T13:42:00Z' })) } }; return { structuredContent: { files: data.filter(d => d[4] === pid).map(d => ({ id: d[0], title: d[1], mimeType: d[2], modifiedTime: '2026-11-14T13:42:00Z' })) } }; }
      if (tool === 'download_file_content') return { structuredContent: { content: data.find(d => d[0] === input.fileId)[3] } };
      return {};
    } };
    GW.token = 'x'; GW.exp = Date.now() + 1e7;
  }, [files]);
  await pg.evaluate(() => go('add')); await pg.waitForTimeout(300);
  await pg.evaluate(() => linkGo('https://drive.google.com/drive/folders/GOLDENfolderGOLDENfolder01', {}));
  // wait until every file is read (and pictures OCR-ed)
  const t0 = Date.now(); let n = 0;
  while (Date.now() - t0 < 240000) { await pg.waitForTimeout(2000); n = await pg.evaluate(() => { const a = allAudits().filter(x => x.A && x.A.sums); const busy = FILES.some(f => (f.type === 'image') && !f.ocr); return busy ? -1 : a.length; }); if (n >= EXPS.reduce((x, e) => x + (e.waitAudits || Object.keys(e.months).length), 0)) { await pg.waitForTimeout(3000); break; } }
  for (const EXP of EXPS) {
  const got = await pg.evaluate((seller) => {
    const L0 = allAudits().filter(x => x.A && x.A.kind === 'ebay'); const L = L0.filter(x => x.a.seller === seller || x.a.name === seller || (x.a.ids || []).includes(seller)); if (!L.length) return null; const a = L[0].a;
    const F = acctFigures(a); reviewModel._all = true; const rv = reviewModel(); reviewModel._all = false; const rows = rv.rows.filter(r => r.a.id === a.id);
    const noCost = []; rows.forEach(r => r.noCost.forEach(o => noCost.push(o.order)));
    const held = {}; L.forEach(x => Object.entries(x.A.holdAmt || {}).forEach(([o, v]) => { held[o] = (held[o] || 0) + v; })); Object.keys(held).forEach(o => { if (held[o] >= 0) delete held[o]; });
    let txt = ''; try { const d = document.createElement('div'); d.innerHTML = reportAcct(a); txt = d.innerText; } catch (e) { txt = 'ERR ' + e.message; }
    const AN = anomalies(a); const anom = Object.values(AN).flat().map(f => '[' + f.s + '] ' + f.t);
    return { anom, F, noCost: noCost.sort(), held, extra: ((rv.ae.extraBy || {})[a.id] || (rv.ae.accts === 1 ? rv.ae.extra : [])).map(r => r.ae), txt, accts: [...new Set(L0.map(x => x.a.id))].length, errors: K.errors.filter(e => !/daily backup|Failed to fetch/.test(e.m)).map(e => e.where + ': ' + e.m.slice(0, 200)) };
  }, EXP.seller);
  const P = s => s;
  ok(got && got.F, `${EXP.seller}: the files were read and audited`);
  if (got && got.F) {
    ok(got.accts === EXPS.length, `files land in ${EXPS.length} account${EXPS.length > 1 ? 's' : ''}`);
    const keys = ['orders', 'units', 'gross', 'refunds', 'claims', 'fo', 'cr', 'ads', 'ins', 'sub', 'po', 'net', 'cogs', 'aeRef', 'profit', 'saleProfit'];
    for (const [m, e] of Object.entries(EXP.months)) {
      const c = got.F.months.find(x => x.m === m); ok(!!c, `${m}: month found`); if (!c) continue;
      const bad = keys.filter(k => e[k] !== undefined && c[k] !== e[k]).map(k => `${k} tool ${money(c[k])} right ${money(e[k])}`);
      ok(!bad.length, `${m}: ${keys.length} figures to the penny ${bad.join('; ')}`);
      ok(Math.abs(c.other) <= 0, `${m}: no unexplained eBay lines (${money(c.other)})`);
    }
    if (EXP.total) { const tb = keys.filter(k => EXP.total[k] !== undefined && got.F.total[k] !== EXP.total[k]).map(k => `${k} ${money(got.F.total[k])} vs ${money(EXP.total[k])}`);
    ok(!tb.length, 'totals to the penny ' + tb.join('; ')); }
    if (EXP.noCostAll) ok(JSON.stringify(got.noCost) === JSON.stringify(EXP.noCostAll), `orders without cost: ${got.noCost.length} (right ${EXP.noCostAll.length}) ${got.noCost.filter(x => !EXP.noCostAll.includes(x)).concat(EXP.noCostAll.filter(x => !got.noCost.includes(x))).join(', ')}`);
    if (EXP.unmatchedAE) ok(JSON.stringify(got.extra.sort()) === JSON.stringify(EXP.unmatchedAE.slice().sort()), `AliExpress orders with no eBay order: ${got.extra.join(', ')} (right ${EXP.unmatchedAE.join(', ')})`);
    if (EXP.stillHeld) ok(JSON.stringify(got.held) === JSON.stringify(EXP.stillHeld), `money still held: ${JSON.stringify(got.held)}`);
    if (EXP.total) ok(!/^ERR/.test(got.txt) && got.txt.includes(money(EXP.total.profit)), 'the report shows the right total profit');
    if (EXP.anomalyHas) EXP.anomalyHas.forEach(t => ok(got.anom.some(x => x.includes(t)), 'tool catches: ' + t));
    if (EXP.reportHas) EXP.reportHas.forEach(t => ok(got.txt.includes(t), 'report says: ' + t));
    ok(!got.errors.length, 'no errors inside the tool ' + got.errors.join(' | '));
  }
  }
  // ledger: every account-month's lines give exactly the audit's numbers, and most lines point to a file row
  const led = await pg.evaluate(() => grpKeys().map(k => { const G = ledger(k); return G ? { k, ok: G.ok, bad: G.checks.filter(c => !c.ok).map(c => c.k + ' ' + c.ledger + '/' + c.audit), n: G.lines.length, src: G.lines.filter(x => x.file).length } : { k, ok: false, bad: ['no ledger'], n: 0, src: 0 }; }));
  ok(led.length && led.every(x => x.ok), `ledger gives the audit's numbers for ${led.length} account-months ${led.filter(x => !x.ok).map(x => x.k + ': ' + x.bad.join(', ')).join('; ')}`);
  ok(led.every(x => x.src >= x.n * 0.9), 'ledger lines say which file they come from');
  const p4 = await pg.evaluate(() => grpKeys().map(k => { const R = proof4(k), A = getAudit(...k.split('|')); return R && R.n === (A.orders || []).filter(o => A.kind === 'ebay' ? o.date && o.qty > 0 : !o.dup && o.gross > 0).length && R.list.every(x => x.p.length === 4); }));
  ok(p4.length && p4.every(Boolean), 'four proofs worked out for every sold order');
  // new screens work on the same data, and checking the folder again never counts anything twice
  const more = await pg.evaluate(async () => { const w = ms => new Promise(r => setTimeout(r, ms)); const a = allAudits()[0].a; const p0 = acctFigures(a).total.profit, f0 = FILES.length;
    const out = {}; for (const v of ['control', 'home', 'review', 'settings', 'history']) { go(v); await w(300); out[v] = document.querySelector('#view').innerText.length; }
    out.partner = /Partner statement/.test(partnerHTML(a) || ''); out.sug = Array.isArray(costSuggest(a)); out.anom = typeof anomalies(a) === 'object';
    await watchRun(true); await w(500); out.same = acctFigures(a).total.profit === p0 && FILES.length === f0; return out; });
  ok(more.control > 200 && more.home > 100 && more.review > 100 && more.settings > 100, 'Control room, Home, Data review and Settings show');
  ok(more.partner && more.sug && more.anom, 'partner statement, quick fixes and anomaly checks build');
  ok(more.same, 'checking the Drive folder again adds nothing twice');
  // the PDF is only the report and stays short
  await pg.evaluate(() => { const a = allAudits()[0].a; S.acct = a.id; S.month = allAudits()[0].m; S.view = 'audit'; rptOn(); });
  await pg.emulateMedia({ media: 'print' }); const pdf = await pg.pdf({ format: 'A4', printBackground: true }); await pg.emulateMedia({ media: 'screen' });
  const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
  ok(pages >= 1 && pages <= Math.max(...EXPS.map(e => e.maxPages || 3)), `PDF is the report only (${pages} pages)`);
  ok(!errs.length, 'no page errors ' + errs.join('; '));
  await b.close(); srv.close(); console.log(fails ? `\n${fails} FAILED` : '\nALL GOLDEN TESTS PASS'); process.exitCode = fails ? 1 : 0;
})();
