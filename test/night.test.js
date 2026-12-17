// The night audit (server, Node, no screen) must give the same numbers as the tool in the browser – to the penny.
const { execFileSync } = require('child_process'); const fs = require('fs'); const path = require('path'); const os = require('os');
const root = path.join(__dirname, '..'); let F = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) F++; };
if (!fs.existsSync(path.join(root, 'server/night/node_modules/jsdom'))) execFileSync('npm', ['ci', '--no-audit', '--no-fund'], { cwd: path.join(root, 'server/night'), stdio: 'inherit' });
const sets = [[path.join(root, 'test/golden/data'), path.join(root, 'test/golden/expected.json')]].concat((process.env.AD_PRIVATE || '').split(':').filter(Boolean).map(d => [d, path.join(d, 'expected.json')]));
for (const [dir, expF] of sets) {
  const out = path.join(os.tmpdir(), 'night-' + process.pid + '.json');
  try { execFileSync('node', [path.join(root, 'server/night/night.js'), '--fake-drive', dir, '--out', out], { stdio: 'pipe', timeout: 300000, env: Object.assign({}, process.env, { AD_NIGHT_CONFIG: '' }) }); } catch (e) { ok(false, `${dir}: night run failed ${String(e.stderr || e).slice(0, 300)}`); continue; }
  const R = JSON.parse(fs.readFileSync(out, 'utf8')), E = JSON.parse(fs.readFileSync(expF, 'utf8'));
  const bad = Object.entries(E.months).filter(([m, x]) => { const r = R.rows.find(y => y.month === m); return !r || r.profit !== x.profit || (x.gross != null && r.sales !== x.gross); }).map(([m, x]) => `${m}: ${(R.rows.find(y => y.month === m) || {}).profit} ≠ ${x.profit}`);
  ok(!bad.length, `${path.basename(dir)}: night audit profit and sales to the penny for ${Object.keys(E.months).length} months ${bad.join('; ')}`);
  ok(R.ledgerAllOk && !R.pageErrors.length && !R.toolErrors.length, `${path.basename(dir)}: ledger proven, no errors ${R.toolErrors.concat(R.pageErrors).join(' | ')}`);
  fs.rmSync(out, { force: true });
}
// a file picked one by one (not in a watched folder) is read from the tool's list, and a hand choice of account is kept
{ const dir = path.join(root, 'test/golden/data'), name = 'AliExpress orders export.xlsx', out = path.join(os.tmpdir(), 'night-x-' + process.pid + '.json'), st = path.join(os.tmpdir(), 'night-s-' + process.pid + '.json');
  fs.writeFileSync(st, JSON.stringify({ prefs: { data: { nightFiles: [{ id: 'F_' + Buffer.from(name).toString('hex'), name, path: '', hint: {}, pick: [] }] }, at: 't' } }));
  execFileSync('node', [path.join(root, 'server/night/night.js'), '--fake-drive', dir, '--state', st, '--out', out], { stdio: 'pipe', timeout: 300000, env: Object.assign({}, process.env, { AD_NIGHT_CONFIG: '', AD_FAKE_HIDE: name }) });
  const R = JSON.parse(fs.readFileSync(out, 'utf8')); const oct = R.rows.find(r => r.month === '2026-10');
  ok(R.picked && R.picked.extra === 1 && oct && oct.profit === 7625, 'a Drive file picked one by one is read from the tool\'s list (profit still to the penny) ' + JSON.stringify(R.picked) + ' ' + (oct && oct.profit));
  fs.rmSync(out, { force: true }); fs.rmSync(st, { force: true }); }
// read only: a night run can never write to Google Drive
const src = fs.readFileSync(path.join(root, 'server/night/night.js'), 'utf8');
ok(/m === 'GET' && \/\^https:\\\/\\\/www\\.googleapis\\.com\\\/drive\\\/v3\\\/files\//.test(src) && /night audit is read only/.test(src), 'night audit only reads Google Drive (all other requests are blocked)');
console.log(F ? F + ' FAILED' : 'ALL NIGHT TESTS PASS'); process.exitCode = F ? 1 : 0;
