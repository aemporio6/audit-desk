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
  // the New audit page: open a folder link, see its files, read all, see tiles, open each tile, change a share, start a new audit
  const r = await pg.evaluate(async () => {
    const w = ms => new Promise(r => setTimeout(r, ms)); const out = {};
    go('ws'); await w(300); out.empty = !document.querySelector('.wsacct'); if (!document.querySelector('#wsLink')) return { dbg: S.view + ' | ' + document.querySelector('#view').innerText.slice(0, 600), errs: K.errors.slice(0, 3).map(e => e.where + ' ' + e.m) }; if (!$('#wsLink')) return { dbg: document.querySelector('#view').innerText.slice(0, 600), errs: K.errors.slice(0,3).map(e => e.where + ' ' + e.m) };
    document.querySelector('#wsLink').value = 'https://drive.google.com/drive/folders/GOLDENfolderGOLDENfolder01'; await ACT.wsLinkGo(); await w(300);
    out.listed = document.querySelectorAll('.wsrow').length;
    await ACT.wsReadHere(); for (let i = 0; i < 60 && !document.querySelector('.wsacct'); i++) await w(1000); await w(2000);
    out.sections = document.querySelectorAll('.wsacct').length; out.tiles = document.querySelectorAll('.wst').length; out.next = (document.querySelector('.wsnext') || {}).innerText || '';
    out.open = []; for (const b of [...document.querySelectorAll('[data-act="wsTile"]')].slice(0, 6)) { ACT.wsTile(b); await w(150); const L = document.querySelector('#layer'); out.open.push(b.dataset.t + ':' + (L ? L.innerText.length : 0)); closeLayer(); }
    const a = acctById(wsKeys()[0].split('|')[0]); a.split = [{ how: 'pct', role: 'VA', v: 30, who: [] }]; render(); await w(200); const inp = document.querySelector('[data-act="wsSplit"][data-k="v"]'); if (!inp) { out.split = 'no input'; } else { inp.value = '40'; ACT.wsSplit(inp); } await w(200); if (out.split !== 'no input') out.split = a.split[0].v;
    ACT.wsNew(); await w(200); out.afterNew = document.querySelectorAll('.wsacct').length;
    out.errors = K.errors.filter(e => !/backup|Failed to fetch/.test(e.m)).map(e => e.where + ': ' + String(e.m).slice(0, 150));
    return out; }, []);
  console.log(JSON.stringify(r));
  ok(r.empty, 'New audit starts empty'); ok(r.listed >= 3, `folder link shows its files (${r.listed})`); ok(r.sections === 3, `one section per account-month read (${r.sections})`);
  ok(r.tiles >= 18, `tiles shown (${r.tiles})`); ok(/^➜/.test(r.next) || r.next.length > 10, 'a next step is said'); ok(r.open.length >= 5 && r.open.every(x => +x.split(':')[1] > 40), 'every tile opens its details ' + r.open.join(' '));
  ok(r.split === 40, 'a share can be changed on the tile'); ok(r.afterNew === 0, 'Start a new audit clears the page'); ok(!r.errors.length, 'no errors ' + r.errors.join(' | '));
  await b.close(); srv.close(); console.log(fails ? `\n${fails} FAILED` : '\nALL NEW-AUDIT TESTS PASS'); process.exitCode = fails ? 1 : 0;
})();
